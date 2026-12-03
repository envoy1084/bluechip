// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {Outcome} from "../../interfaces/types/Outcome.sol";

/// @title StopLossFloor
/// @notice An asset the operation sold was priced at or under the floor set for it, so a stop-loss guard never sells
/// at a good price. Buys are not affected.
library StopLossFloor {
    /// @notice The highest price each asset may be sold at (USD × 1e18 per whole token), one per asset of the agent in
    /// its order; 0 means the agent never sells that asset.
    struct Config {
        uint128[] floors;
    }

    /// @notice An asset the operation sold is priced above its floor.
    error AboveFloor(address token);

    function check(Outcome memory outcome, Config memory limits) internal pure {
        for (uint256 i = 0; i < outcome.holdings.length; ++i) {
            if (outcome.holdings[i].afterward >= outcome.holdings[i].before) continue;
            // A floor of 0 refuses every sale: assets are valued only at a price above 0. The configuration has one
            // floor per asset, and this rule needs every tradable asset priced, so a sale always has a price here.
            if (outcome.holdings[i].price > limits.floors[outcome.holdings[i].index]) {
                revert AboveFloor(outcome.holdings[i].token);
            }
        }
    }
}
