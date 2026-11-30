// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {Valuation} from "../../src/lib/Valuation.sol";
import {Rebalance} from "../../src/rules/Rebalance.sol";
import {StopLossFloor} from "../../src/rules/StopLossFloor.sol";

/// @notice The rules the shared vectors leave out, called on a valuation written by hand.
contract RulesHarness {
    function stopLossFloor(Valuation memory valuation, StopLossFloor.Config memory limits) external pure {
        StopLossFloor.check(valuation, limits);
    }

    function rebalance(Valuation memory valuation, Rebalance.Config memory limits) external pure {
        Rebalance.check(valuation, limits);
    }
}
