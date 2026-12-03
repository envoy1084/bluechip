// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {TradeMath} from "../../core/libraries/TradeMath.sol";
import {Outcome} from "../../interfaces/types/Outcome.sol";

/// @title SlippageBudget
/// @notice What the agent loses to prices, decaying linearly over its window, stays within a budget. The rule set
/// keeps each agent's ledger; this decides its next value.
/// @dev A dollar budget, not a share of the portfolio: it needs no valuation of assets that didn't move, so it runs in
/// the traded scope, and it can't grow with money the agent doesn't manage. The ledger refills as it decays: an agent
/// that keeps it full loses up to about twice the budget over one window, and never more than the budget at once.
library SlippageBudget {
    /// @notice The budget (USD × 1e18) and the window losses decay over, in seconds.
    struct Config {
        uint128 budget;
        uint32 window;
    }

    /// @notice The agent's losses to prices over its window passed its budget.
    error OverSlippageBudget();

    /// @notice The shortest window a budget bounds loss over: a window of a few seconds empties itself every block,
    /// so the budget would bound one operation and nothing across them.
    uint256 internal constant MIN_WINDOW = 1 hours;

    function valid(Config memory limits) internal pure returns (bool) {
        return limits.window >= MIN_WINDOW;
    }

    /// @notice The ledger's loss after this operation, from its loss `used` written at `updatedAt`; reverts past the
    /// budget.
    function charge(uint256 used, uint256 updatedAt, Outcome memory outcome, Config memory limits)
        internal
        pure
        returns (uint256)
    {
        uint256 decayed = TradeMath.decayed(used, updatedAt, outcome.time, limits.window);
        if (decayed + outcome.lost > limits.budget) revert OverSlippageBudget();
        return decayed + outcome.lost;
    }
}
