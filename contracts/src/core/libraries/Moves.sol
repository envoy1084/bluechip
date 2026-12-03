// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {AgentAssets} from "./AgentAssets.sol";
import {AgentConfig} from "./AgentConfig.sol";
import {Catalog} from "./Catalog.sol";
import {TokenReads} from "./TokenReads.sol";

/// @notice What moved in an operation, measured from balances before and after its calls (never read from calldata),
/// and what `TradeGuard` checks of it itself, before any price or rule: each asset that moved is tradable, in the
/// agent's direction, paid for in cash; unpriced ones only against cash, all one way.
library Moves {
    /// @notice One measured asset: its position among the agent's assets, token, decimals, whether it's priced and
    /// tradable, its catalog flags, the balances before and after, and its price (USD × 1e18), when that was set and whether its market
    /// is open. Prices are filled in after `check`, for the assets `needsPrice` names.
    struct Asset {
        uint256 index;
        address token;
        uint256 decimals;
        bool priced;
        bool tradable;
        uint8 flags;
        uint256 before;
        uint256 afterward;
        uint256 price;
        uint256 updatedAt;
        bool open;
    }

    struct Input {
        uint8 mode;
        AgentConfig.Prices prices;
        bool portfolio;
        uint256 cashBefore;
        uint256 cashAfter;
        uint256 cashDecimals;
        uint256 cashPrice;
        Asset[] assets;
        uint256 time;
        address cashToken;
        uint256 cashUpdatedAt;
        bool cashOpen;
        bool cashMoved;
    }

    /// @notice An asset moved that the agent may not trade.
    error NotTradable(address token);
    /// @notice An asset moved against the agent's direction (bought by a sell-only agent, or sold by a buy-only one).
    error WrongDirection(address token);
    /// @notice A single asset moved without cash moving the other way.
    error NoCashSide();
    /// @notice An unpriced asset moved alongside a priced one, against another's direction, or without cash the other
    /// way: its value can't be measured, so it trades only against cash.
    error UnpricedMove(address token);

    /// @notice The balances `preCheck` keeps, a word each: cash, then each of the agent's assets (0 for one the scope
    /// doesn't measure).
    function balances(
        bytes memory config,
        Catalog.Header memory header,
        AgentAssets.Assets memory assets,
        address account
    ) internal view returns (uint256[] memory list) {
        uint256 measured = AgentAssets.measured(config);
        list = new uint256[](assets.count + 1);
        list[0] = TokenReads.balanceOf(header.cash.token, account);
        for (uint256 i; i < assets.count; ++i) {
            if ((measured >> i) & 1 == 0) continue;
            list[i + 1] = TokenReads.balanceOf(Catalog.tokenAt(assets.table, AgentAssets.entryOf(assets, i)), account);
        }
    }

    /// @notice The balances after the calls against those before (a word each, as `balances` gave them).
    function measure(
        bytes memory config,
        Catalog.Header memory header,
        AgentAssets.Assets memory assets,
        bytes calldata balancesBefore,
        address account
    ) internal view returns (Input memory input) {
        input.mode = AgentConfig.mode(config);
        input.prices = AgentConfig.prices(config);
        input.portfolio = AgentConfig.scope(config) == AgentConfig.PORTFOLIO;
        input.cashBefore = _word(balancesBefore, 0);
        input.cashAfter = TokenReads.balanceOf(header.cash.token, account);
        // Measured before the guard adds a fee back: a switch that pays one moves cash too.
        input.cashMoved = input.cashAfter != input.cashBefore;
        input.cashDecimals = header.cash.decimals;
        input.cashToken = header.cash.token;
        input.time = block.timestamp;

        uint256 measured = AgentAssets.measured(config);
        input.assets = _room(assets.count);
        uint256 count = 0;
        for (uint256 i; i < assets.count; ++i) {
            if ((measured >> i) & 1 == 0) continue;
            input.assets[count++] = _asset(assets, i, account);
        }
        Asset[] memory measuredAssets = input.assets;
        assembly ("memory-safe") {
            mstore(measuredAssets, count)
        }
        for (uint256 i; i < count; ++i) {
            measuredAssets[i].before = _word(balancesBefore, measuredAssets[i].index + 1);
        }
    }

    /// @dev The agent's `i`th asset as measured: its entry and its balance now (`measure` adds the one before).
    function _asset(AgentAssets.Assets memory assets, uint256 i, address account)
        private
        view
        returns (Asset memory asset)
    {
        uint256 entryAt = AgentAssets.entryOf(assets, i);
        asset.index = i;
        asset.token = Catalog.tokenAt(assets.table, entryAt);
        asset.decimals = Catalog.decimalsAt(assets.table, entryAt);
        asset.priced = Catalog.kindAt(assets.table, entryAt) != Catalog.UNPRICED;
        asset.tradable = (AgentConfig.tradable(assets.config) >> i) & 1 == 1;
        asset.flags = Catalog.flagsAt(assets.table, entryAt);
        asset.afterward = TokenReads.balanceOf(asset.token, account);
    }

    /// @notice Checks the moves; returns how many assets moved and whether the operation is priced (it moved no
    /// unpriced asset).
    function check(Input memory input) internal pure returns (uint256 moved, bool priced) {
        priced = true;
        bool grewAlone = false;
        uint256 grew = 0;

        for (uint256 i; i < input.assets.length; ++i) {
            Asset memory asset = input.assets[i];
            if (asset.afterward == asset.before) continue;

            ++moved;
            bool up = asset.afterward > asset.before;
            if (!asset.tradable) revert NotTradable(asset.token);
            if ((input.mode == AgentConfig.BUY && !up) || (input.mode == AgentConfig.SELL && up)) {
                revert WrongDirection(asset.token);
            }
            if (!asset.priced) priced = false;
            if (up) ++grew;
            grewAlone = up;
        }

        if (!priced) _checkUnpriced(input, moved, grew);
        if (moved != 1) return (moved, priced);
        if (grewAlone ? input.cashAfter >= input.cashBefore : input.cashAfter <= input.cashBefore) revert NoCashSide();
    }

    /// @notice Whether `asset` needs a price for a priced operation: it's held before or after, and, in the traded
    /// scope, it moved.
    function needsPrice(Input memory input, Asset memory asset) internal pure returns (bool) {
        // An unpriced asset in a priced operation didn't move (`check`): it has no value to add to the totals.
        if (!asset.priced || (asset.before == 0 && asset.afterward == 0)) return false;
        return input.portfolio || asset.afterward != asset.before;
    }

    /// @dev An operation that moved an unpriced asset moved only unpriced assets, all one way, with cash the other.
    function _checkUnpriced(Input memory input, uint256 moved, uint256 grew) private pure {
        bool allUp = grew == moved;
        bool allDown = grew == 0;
        bool cashOpposite = allUp ? input.cashAfter < input.cashBefore : input.cashAfter > input.cashBefore;
        for (uint256 i; i < input.assets.length; ++i) {
            Asset memory asset = input.assets[i];
            if (asset.afterward == asset.before) continue;
            if (asset.priced || !(allUp || allDown) || !cashOpposite) revert UnpricedMove(asset.token);
        }
    }

    /// @dev Room for `length` pointers, without the zeroed struct `new` builds for each: `measure` sets every slot it
    /// keeps and cuts the length to those.
    function _room(uint256 length) private pure returns (Asset[] memory list) {
        assembly ("memory-safe") {
            list := mload(0x40)
            mstore(list, length)
            mstore(0x40, add(list, shl(5, add(length, 1))))
        }
    }

    function _word(bytes calldata data, uint256 index) private pure returns (uint256) {
        return uint256(bytes32(data[32 * index:32 * index + 32]));
    }
}
