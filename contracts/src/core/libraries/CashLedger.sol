// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

/// @notice An agent's daily cash ledger, one word per agent and account: `day << 128 | spent`, the cash spent in the
/// latest UTC day charged.
library CashLedger {
    /// @notice One UTC day: the daily cash budget's period.
    uint256 internal constant DAY = 1 days;

    /// @notice What `word` says was spent on the UTC day containing `time`.
    function spentOn(uint256 word, uint256 time) internal pure returns (uint256) {
        // The low half of a ledger word is the amount.
        // forge-lint: disable-next-line(unsafe-typecast)
        return word >> 128 == time / DAY ? uint128(word) : 0;
    }

    /// @notice `word` with `cost` charged on the day containing `time`, and that day's total. The caller checks the
    /// total against the daily budget (a `uint128`) before storing it.
    function charge(uint256 word, uint256 time, uint256 cost) internal pure returns (uint256 next, uint256 used) {
        used = spentOn(word, time) + cost;
        next = (time / DAY) << 128 | used;
    }
}
