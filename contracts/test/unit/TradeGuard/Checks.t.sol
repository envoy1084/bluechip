// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {TradeGuard} from "../../../src/TradeGuard.sol";
import {Outcome} from "../../../src/lib/Outcome.sol";
import {TradeGuardTest} from "../../utils/TradeGuardTest.sol";

/// @notice What the guard checks on every operation, before any rule: what moved, that a single stock was paid for,
/// that a stock the agent can't trade didn't move, and that Base's sequencer can be trusted.
contract TradeGuardChecksTest is TradeGuardTest {
    function setUp() public override {
        super.setUp();
        configure(SESSION, portfolio());
    }

    function test_aFairBuyPasses() public {
        bytes memory context = begin();
        buy(0, 100e6, 1e8);

        finish(context);
    }

    function test_anOperationThatMovedNoStockReadsNoPriceAndRunsNoRule() public {
        for (uint256 i = 0; i < STOCKS; ++i) {
            feeds[i].setUnreadable(true);
        }
        sequencer.setUnreadable(true);
        bytes memory context = begin();

        finish(context);
    }

    function test_cashLeavingWithoutAStockArrivingReverts() public {
        bytes memory context = begin();
        usdc.burn(account, 100e6);

        vm.expectRevert(TradeGuard.CashWithoutStock.selector);
        finish(context);
    }

    function test_cashArrivingWithoutAStockLeavingPasses() public {
        bytes memory context = begin();
        usdc.mint(account, 100e6);

        finish(context);
    }

    function test_aStockArrivingWithoutPaymentReverts() public {
        bytes memory context = begin();
        stocks[0].mint(account, 1e8);

        vm.expectRevert(Outcome.NoCashSide.selector);
        finish(context);
    }

    function test_aStockLeavingWithoutProceedsReverts() public {
        bytes memory context = begin();
        stocks[0].burn(account, 1e8);

        vm.expectRevert(Outcome.NoCashSide.selector);
        finish(context);
    }

    function test_aStockTheAgentOnlyValuesRevertsWhenItMoves() public {
        bytes memory context = begin();
        buy(3, 100e6, 1e8);

        vm.expectRevert(abi.encodeWithSelector(Outcome.NotAllowedStock.selector, address(stocks[3])));
        finish(context);
    }

    function test_aDownSequencerReverts() public {
        sequencer.set(1, NOW - 2 hours, NOW - 2 hours);
        bytes memory context = begin();
        buy(0, 100e6, 1e8);

        vm.expectRevert(TradeGuard.SequencerDown.selector);
        finish(context);
    }

    function test_aSequencerBackWithinTheGraceHourReverts() public {
        sequencer.set(0, NOW - 1 hours, NOW - 1 hours);
        bytes memory context = begin();
        buy(0, 100e6, 1e8);

        vm.expectRevert(TradeGuard.SequencerDown.selector);
        finish(context);
    }

    function test_aSequencerRoundNeverFilledReverts() public {
        sequencer.set(0, 0, NOW - 2 hours);
        bytes memory context = begin();
        buy(0, 100e6, 1e8);

        vm.expectRevert(TradeGuard.SequencerDown.selector);
        finish(context);
    }

    function test_aFreshPriceOnAWeekendIsPausedForAnAgentThatDoesntTradeThen() public {
        // Saturday 28 November 2026, 12:00 UTC: the US market is closed, whatever the feed's age.
        uint256 saturday = NOW - 2 days;
        vm.warp(saturday);
        sequencer.set(0, saturday - 2 hours, saturday - 2 hours);
        for (uint256 i; i < STOCKS; ++i) {
            feeds[i].set(PRICE, saturday - 60, saturday - 60);
        }
        bytes memory context = begin();
        buy(0, 100e6, 1e8);

        vm.expectRevert(abi.encodeWithSelector(Outcome.PausedTradingOff.selector, address(stocks[0])));
        finish(context);
    }

    function test_aSequencerBackJustPastTheGraceHourPasses() public {
        sequencer.set(0, NOW - 1 hours - 1, NOW - 1 hours - 1);
        bytes memory context = begin();
        buy(0, 100e6, 1e8);

        finish(context);
    }
}
