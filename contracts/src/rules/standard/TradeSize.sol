// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {TradeMath} from "../../core/libraries/TradeMath.sol";
import {Outcome} from "../../interfaces/types/Outcome.sol";

/// @title TradeSize
/// @notice Each asset an operation moved is worth at least the smallest trade and at most the largest, at its price.
/// An unpriced operation passes: its size is bounded by the cash limits.
library TradeSize {
    /// @notice The smallest and largest trade, USD × 1e18.
    struct Config {
        uint128 minTrade;
        uint128 maxTrade;
    }

    /// @notice A trade worth less than the smallest trade.
    error TooSmall(address token);
    /// @notice A trade worth more than the agent may trade at once.
    error OverTradeSize(address token);

    function valid(Config memory limits) internal pure returns (bool) {
        return limits.minTrade <= limits.maxTrade;
    }

    function check(Outcome memory outcome, Config memory limits) internal pure {
        if (!outcome.priced) return;
        for (uint256 i = 0; i < outcome.holdings.length; ++i) {
            uint256 before = outcome.holdings[i].before;
            uint256 afterward = outcome.holdings[i].afterward;
            if (afterward == before) continue;
            uint256 value = TradeMath.valueOf(
                afterward > before ? afterward - before : before - afterward,
                outcome.holdings[i].price,
                outcome.holdings[i].decimals
            );
            if (value < limits.minTrade) revert TooSmall(outcome.holdings[i].token);
            if (value > limits.maxTrade) revert OverTradeSize(outcome.holdings[i].token);
        }
    }
}
