// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {Outcome} from "../../interfaces/types/Outcome.sol";

/// @title UnitLimits
/// @notice How much of each asset may move, either way, in one operation and in one UTC day, counted in the token's
/// own units: a limit that needs no price, so it bounds what an agent does with an unpriced asset too.
library UnitLimits {
    uint256 internal constant DAY = 1 days;

    /// @notice Per asset of the agent, in its order: the most units per operation and per UTC day.
    struct Config {
        uint128[] perOperation;
        uint128[] perDay;
    }

    /// @notice More of an asset moved than one operation may move.
    error OverOperationUnits(address token);
    /// @notice More of an asset moved today than one day may move.
    error OverDailyUnits(address token);

    /// @notice How much the `i`th holding moved.
    function moved(Outcome memory outcome, uint256 i) internal pure returns (uint256) {
        uint256 before = outcome.holdings[i].before;
        uint256 afterward = outcome.holdings[i].afterward;
        return afterward > before ? afterward - before : before - afterward;
    }

    /// @notice A day ledger after `amount` more of the asset moved at `time`, from `word` (`day << 128 | used`);
    /// reverts past the operation's or the day's limit.
    function charge(uint256 word, uint256 amount, uint256 time, uint256 perOperation, uint256 perDay, address token)
        internal
        pure
        returns (uint256)
    {
        if (amount > perOperation) revert OverOperationUnits(token);
        uint256 day = time / DAY;
        // The low half of a ledger word is the amount.
        // forge-lint: disable-next-line(unsafe-typecast)
        uint256 used = word >> 128 == day ? uint128(word) : 0;
        if (used + amount > perDay) revert OverDailyUnits(token);
        return day << 128 | (used + amount);
    }
}
