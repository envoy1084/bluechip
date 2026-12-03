// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {TradeMath} from "../../core/libraries/TradeMath.sol";
import {Outcome} from "../../interfaces/types/Outcome.sol";

/// @title StockCap
/// @notice An asset the operation bought ends at most the cap's share of the portfolio.
library StockCap {
    /// @notice The largest share of the portfolio one asset may reach through a buy, in basis points.
    struct Config {
        uint16 maxBps;
    }

    /// @notice An asset the operation bought would pass the most the portfolio may hold of one asset.
    error OverStockCap(address token);

    function valid(Config memory limits) internal pure returns (bool) {
        return limits.maxBps <= TradeMath.BPS;
    }

    function check(Outcome memory outcome, Config memory limits) internal pure {
        for (uint256 i = 0; i < outcome.holdings.length; ++i) {
            if (outcome.holdings[i].afterward <= outcome.holdings[i].before) continue;
            uint256 value = TradeMath.valueOf(
                outcome.holdings[i].afterward, outcome.holdings[i].price, outcome.holdings[i].decimals
            );
            if (!TradeMath.isAtMostBps(value, outcome.totalAfter, limits.maxBps)) {
                revert OverStockCap(outcome.holdings[i].token);
            }
        }
    }
}
