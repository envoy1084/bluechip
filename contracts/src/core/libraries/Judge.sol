// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {Holding, Outcome} from "../../interfaces/types/Outcome.sol";
import {AgentConfig} from "./AgentConfig.sol";
import {TradeMath} from "./TradeMath.sol";

/// @notice What `TradeGuard` checks itself after an operation's calls, before any rule: which assets moved (each
/// tradable, in the agent's direction, paid for in cash; unpriced ones only against cash, all one way), and the
/// outcome's value at the prices read. Moves are measured from balances, never read from calldata.
/// @dev Pure, so the vectors and fuzz tests run through it without a chain.
library Judge {
    /// @notice One measured asset: its position among the agent's assets, token, decimals, whether it's priced and
    /// tradable, the balances before and after, and its price (USD × 1e18), when that was set and whether its market
    /// is open. Prices are filled in by `TradeGuard` between `checkMoves` and `value`, for the assets `needsPrice` names.
    struct Asset {
        uint256 index;
        address token;
        uint256 decimals;
        bool priced;
        bool tradable;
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
    /// @notice A moved asset's price is older than the paused age, or an asset has no price: nothing trades on it.
    error PricesStale(address token);
    /// @notice An asset traded while its price was paused, and the agent doesn't trade then.
    error PausedTradingOff(address token);

    /// @notice Checks the moves; returns how many assets moved and whether the operation is priced (it moved no
    /// unpriced asset).
    function checkMoves(Input memory input) internal pure returns (uint256 moved, bool priced) {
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
        // An unpriced asset in a priced operation didn't move (`checkMoves`): it has no value to add to the totals.
        if (!asset.priced || (asset.before == 0 && asset.afterward == 0)) return false;
        return input.portfolio || asset.afterward != asset.before;
    }

    /// @notice The outcome for the rules. A priced operation is valued at the prices filled in, those of the assets
    /// that moved checked for age and a paused market; an unpriced one carries only the moved assets' balances.
    function value(Input memory input, bool priced) internal pure returns (Outcome memory outcome) {
        outcome.cashBefore = input.cashBefore;
        outcome.cashAfter = input.cashAfter;
        outcome.cashDecimals = input.cashDecimals;
        outcome.cashPrice = input.cashPrice;
        outcome.priced = priced;
        outcome.time = input.time;

        Holding[] memory holdings = _room(input.assets.length);
        uint256 count = 0;
        if (!priced) {
            for (uint256 i; i < input.assets.length; ++i) {
                Asset memory asset = input.assets[i];
                if (asset.afterward == asset.before) continue;
                holdings[count++] = Holding(asset.index, asset.token, asset.decimals, asset.before, asset.afterward, 0);
            }
            outcome.holdings = _cut(holdings, count);
            return outcome;
        }

        uint256 cashBefore = TradeMath.valueOf(input.cashBefore, input.cashPrice, input.cashDecimals);
        uint256 cashAfter = TradeMath.valueOf(input.cashAfter, input.cashPrice, input.cashDecimals);
        outcome.totalBefore = cashBefore;
        outcome.totalAfter = cashAfter;
        uint256 valueIn = cashAfter > cashBefore ? cashAfter - cashBefore : 0;
        uint256 valueOut = cashBefore > cashAfter ? cashBefore - cashAfter : 0;

        for (uint256 i; i < input.assets.length; ++i) {
            Asset memory asset = input.assets[i];
            if (!needsPrice(input, asset)) continue;

            if (asset.price == 0) revert PricesStale(asset.token);
            uint256 before = TradeMath.valueOf(asset.before, asset.price, asset.decimals);
            uint256 afterward = TradeMath.valueOf(asset.afterward, asset.price, asset.decimals);
            outcome.totalBefore += before;
            outcome.totalAfter += afterward;
            holdings[count++] =
                Holding(asset.index, asset.token, asset.decimals, asset.before, asset.afterward, asset.price);
            // An asset the operation didn't move is valued at its last price, however old: the same before and after,
            // it adds nothing to what was lost or traded, and one late feed doesn't stop every trade of the portfolio.
            if (asset.afterward == asset.before) continue;

            uint256 age = input.time > asset.updatedAt ? input.time - asset.updatedAt : 0;
            if (age > input.prices.pausedAge) revert PricesStale(asset.token);
            if (!asset.open || age > input.prices.liveAge) {
                if (!input.prices.tradeWhilePaused) revert PausedTradingOff(asset.token);
                outcome.paused = true;
            }
            if (afterward > before) valueIn += afterward - before;
            else valueOut += before - afterward;
        }

        outcome.holdings = _cut(holdings, count);
        outcome.lost = outcome.totalBefore > outcome.totalAfter ? outcome.totalBefore - outcome.totalAfter : 0;
        // One trade's size, whichever way it went: adding both legs of a switch would double it, and with it the loss
        // a fair-price collar allows.
        outcome.traded = valueIn > valueOut ? valueIn : valueOut;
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

    /// @dev Room for `length` pointers, without the zeroed struct `new` builds for each: every slot used is set before
    /// it's read, and `_cut` sets the length to those.
    function _room(uint256 length) private pure returns (Holding[] memory holdings) {
        assembly ("memory-safe") {
            holdings := mload(0x40)
            mstore(holdings, length)
            mstore(0x40, add(holdings, shl(5, add(length, 1))))
        }
    }

    function _cut(Holding[] memory holdings, uint256 count) private pure returns (Holding[] memory) {
        assembly ("memory-safe") {
            mstore(holdings, count)
        }
        return holdings;
    }
}
