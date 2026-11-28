// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {Valuation} from "../lib/Valuation.sol";

/// @title StopLossFloor
/// @notice A stock the operation sold had Chainlink's price at or under the floor set for it, so a Stop-loss guard never
/// sells at a good price. Buys are not affected.
library StopLossFloor {
    /// @notice The highest price each stock may be sold at (USD, 8 decimals, Chainlink's scale), one per market in the
    /// guard's order; 0 means the agent never sells that stock.
    struct Config {
        uint64[] floors;
    }

    /// @notice A stock the operation sold is priced above its floor.
    error AboveFloor(address token);

    function check(Valuation memory valuation, Config memory limits) internal pure {
        for (uint256 i = 0; i < valuation.holdings.length; ++i) {
            if (valuation.holdings[i].afterward >= valuation.holdings[i].before) continue;

            // A floor of 0 refuses every sale: `TradeGuard` values a stock only at a price above 0. The guard checks at
            // configure that there is one floor per market.
            if (valuation.holdings[i].price > limits.floors[valuation.holdings[i].index]) {
                revert AboveFloor(valuation.holdings[i].token);
            }
        }
    }
}
