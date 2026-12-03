// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {Holding, Outcome} from "../../interfaces/types/Outcome.sol";
import {Moves} from "./Moves.sol";
import {TradeMath} from "./TradeMath.sol";

/// @notice An operation's outcome for its rules, from what moved at the prices read.
/// @dev Pure, so the vectors and fuzz tests run through it without a chain.
library Value {
    /// @notice A moved asset's price is older than the paused age, or an asset has no price: nothing trades on it.
    error PricesStale(address token);
    /// @notice An asset traded while its price was paused, and the agent doesn't trade then.
    error PausedTradingOff(address token);

    /// @notice The outcome for the rules. A priced operation is valued at the prices filled in, those of the assets
    /// that moved checked for age and a paused market; an unpriced one carries only the moved assets' balances.
    function outcomeOf(Moves.Input memory input, bool priced) internal pure returns (Outcome memory outcome) {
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
                Moves.Asset memory asset = input.assets[i];
                if (asset.afterward == asset.before) continue;
                holdings[count++] =
                    Holding(asset.index, asset.token, asset.decimals, asset.before, asset.afterward, 0, asset.flags);
            }
            outcome.holdings = _cut(holdings, count);
            return outcome;
        }

        // Cash is judged as an asset is: a move of it on a price past the paused age is refused, one past the live age
        // (or in a closed market) is paused. Unpriced cash is a dollar now, never either.
        if (input.cashMoved) {
            _judgeAge(input, input.cashToken, input.cashUpdatedAt, input.cashOpen, outcome);
        }

        uint256 cashBefore = TradeMath.valueOf(input.cashBefore, input.cashPrice, input.cashDecimals);
        uint256 cashAfter = TradeMath.valueOf(input.cashAfter, input.cashPrice, input.cashDecimals);
        outcome.totalBefore = cashBefore;
        outcome.totalAfter = cashAfter;
        uint256 valueIn = cashAfter > cashBefore ? cashAfter - cashBefore : 0;
        uint256 valueOut = cashBefore > cashAfter ? cashBefore - cashAfter : 0;

        for (uint256 i; i < input.assets.length; ++i) {
            Moves.Asset memory asset = input.assets[i];
            if (!Moves.needsPrice(input, asset)) continue;

            if (asset.price == 0) revert PricesStale(asset.token);
            uint256 before = TradeMath.valueOf(asset.before, asset.price, asset.decimals);
            uint256 afterward = TradeMath.valueOf(asset.afterward, asset.price, asset.decimals);
            outcome.totalBefore += before;
            outcome.totalAfter += afterward;
            holdings[count++] = Holding(
                asset.index, asset.token, asset.decimals, asset.before, asset.afterward, asset.price, asset.flags
            );
            // An asset the operation didn't move is valued at its last price, however old: the same before and after,
            // it adds nothing to what was lost or traded, and one late feed doesn't stop every trade of the portfolio.
            if (asset.afterward == asset.before) continue;

            _judgeAge(input, asset.token, asset.updatedAt, asset.open, outcome);
            if (afterward > before) valueIn += afterward - before;
            else valueOut += before - afterward;
        }

        outcome.holdings = _cut(holdings, count);
        outcome.lost = outcome.totalBefore > outcome.totalAfter ? outcome.totalBefore - outcome.totalAfter : 0;
        // One trade's size, whichever way it went: adding both legs of a switch would double it, and with it the loss
        // a fair-price collar allows.
        outcome.traded = valueIn > valueOut ? valueIn : valueOut;
    }

    /// @dev A moved price's age: dated after now, or past the paused age, nothing trades on it; past the live age, or with its market closed,
    /// it is paused, which the agent may trade on only when it says so.
    function _judgeAge(Moves.Input memory input, address token, uint256 updatedAt, bool open, Outcome memory outcome)
        private
        pure
    {
        // A price dated after now is no price: a source can't make itself fresh by reporting the future.
        if (updatedAt > input.time) revert PricesStale(token);
        uint256 age = input.time - updatedAt;
        if (age > input.prices.pausedAge) revert PricesStale(token);
        if (!open || age > input.prices.liveAge) {
            if (!input.prices.tradeWhilePaused) revert PausedTradingOff(token);
            outcome.paused = true;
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
