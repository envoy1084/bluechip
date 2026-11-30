// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {TradeMath} from "../lib/TradeMath.sol";
import {Valuation} from "../lib/Valuation.sol";

/// @title SlippageBudget
/// @notice What the agent loses to prices, decaying linearly over its window, stays within a budget in dollars. The
/// guard keeps each agent's ledger; this decides its next value.
/// @dev A dollar budget, not a share of the portfolio: it needs no valuation of stocks that didn't move, so an agent
/// with trade rules only runs in the guard's traded scope, and it can't grow with money the agent doesn't manage.
library SlippageBudget {
    /// @notice The budget in USDC units, and the window losses decay over, in seconds.
    struct Config {
        uint64 budgetUsdc;
        uint32 window;
    }

    /// @notice The agent's losses to prices over its window passed its budget.
    error OverSlippageBudget();

    /// @notice The ledger's loss after this operation, from its loss `used` written at `updatedAt`; reverts past the
    /// budget.
    function charge(uint256 used, uint256 updatedAt, Valuation memory valuation, Config memory limits)
        internal
        pure
        returns (uint256)
    {
        uint256 decayed = TradeMath.decayed(used, updatedAt, valuation.time, limits.window);
        if (decayed + valuation.lost > limits.budgetUsdc) revert OverSlippageBudget();
        return decayed + valuation.lost;
    }
}
