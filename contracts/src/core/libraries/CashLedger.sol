// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

/// @notice An agent's daily cash ledger, one word per agent and account: whether the agent is armed (the top bit),
/// the latest UTC day charged and the cash spent in it, `armed | day << 128 | spent`.
/// @dev Armed means the guard's execution slot was configured for this agent: validation refuses an agent that never
/// was, so no session can run the guard's validation without its checks after the calls. A day number fits far below
/// the top bit, and the amount in the low half (at most a daily budget, a `uint128`).
library CashLedger {
    /// @notice One UTC day: the daily cash budget's period.
    uint256 internal constant DAY = 1 days;

    /// @notice The armed bit.
    uint256 internal constant ARMED = 1 << 255;

    /// @notice `word`, armed.
    function arm(uint256 word) internal pure returns (uint256) {
        return word | ARMED;
    }

    function armed(uint256 word) internal pure returns (bool) {
        return word & ARMED != 0;
    }

    /// @notice What `word` says was spent on the UTC day containing `time`.
    function spentOn(uint256 word, uint256 time) internal pure returns (uint256) {
        // The low half of a ledger word is the amount.
        // forge-lint: disable-next-line(unsafe-typecast)
        return (word & ~ARMED) >> 128 == time / DAY ? uint128(word) : 0;
    }

    /// @notice `word` with `cost` charged on the day containing `time`, still armed if it was, and that day's total. The
    /// caller checks the total against the daily budget (a `uint128`) before storing it.
    function charge(uint256 word, uint256 time, uint256 cost) internal pure returns (uint256 next, uint256 used) {
        used = spentOn(word, time) + cost;
        next = (word & ARMED) | (time / DAY) << 128 | used;
    }

    /// @notice `word` with the day containing `time` at least `spent`: the larger of what it says and what an earlier
    /// release's guard says the agent spent today, so moving an agent never gives it a fresh day.
    function carry(uint256 word, uint256 time, uint256 spent) internal pure returns (uint256) {
        if (spent <= spentOn(word, time)) return word;
        return (word & ARMED) | (time / DAY) << 128 | spent;
    }
}
