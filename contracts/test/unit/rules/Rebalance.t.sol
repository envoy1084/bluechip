// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {Test} from "forge-std/Test.sol";

import {Holding, Valuation} from "../../../src/lib/Valuation.sol";
import {Rebalance} from "../../../src/rules/Rebalance.sol";
import {RulesHarness} from "../../utils/RulesHarness.sol";

/// @notice The Rebalancer's refusals the shared vectors leave out. A portfolio of $70 of stock A and $30 of stock B,
/// both at $1, no cash, targeting half of each: a drift of 2,000 bps.
contract RebalanceTest is Test {
    RulesHarness internal rules = new RulesHarness();
    address internal stockA = makeAddr("stock A");
    address internal stockB = makeAddr("stock B");

    function test_aTradeTowardTheTargetPasses() public view {
        rules.rebalance(move(70e8, 60e8, 30e8, 40e8), limits(100, 100));
    }

    function test_aTradeThatBarelyNarrowsTheDriftReverts() public {
        // $0.10 of A into B: the drift goes from 2,000 to 1,990 bps, short of the 100 bps of progress asked for.
        vm.expectRevert(Rebalance.NoProgress.selector);
        rules.rebalance(move(70e8, 69.9e8, 30e8, 30.1e8), limits(100, 100));
    }

    function test_aTradeLosingMoreThanTheCollarReverts() public {
        // $10 of A for $5 of B: $5 of $100 lost, past the 1% collar.
        vm.expectRevert(Rebalance.LosesValue.selector);
        rules.rebalance(move(70e8, 60e8, 30e8, 35e8), limits(100, 100));
    }

    function test_aTradeLosingJustTheCollarPasses() public view {
        // $10 of A for $9 of B: $1 of $100 lost, the 1% collar exactly.
        rules.rebalance(move(70e8, 60e8, 30e8, 39e8), limits(100, 100));
    }

    /// @dev Stock A from `aBefore` to `aAfter` shares and stock B from `bBefore` to `bAfter`, both at $1.
    function move(uint256 aBefore, uint256 aAfter, uint256 bBefore, uint256 bAfter)
        internal
        view
        returns (Valuation memory valuation)
    {
        valuation.holdings = new Holding[](2);
        valuation.holdings[0] = Holding(0, stockA, aBefore, aAfter, 1e8);
        valuation.holdings[1] = Holding(1, stockB, bBefore, bAfter, 1e8);
        valuation.totalBefore = (aBefore + bBefore) / 100;
        valuation.totalAfter = (aAfter + bAfter) / 100;
    }

    function limits(uint16 progressBps, uint16 collarBps) internal pure returns (Rebalance.Config memory config) {
        config.targetBps = new uint16[](2);
        config.targetBps[0] = 5000;
        config.targetBps[1] = 5000;
        config.bandBps = 500;
        config.overshootBps = 100;
        config.progressBps = progressBps;
        config.collarBps = collarBps;
    }
}
