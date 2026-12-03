// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {Test} from "forge-std/Test.sol";

import {AgentConfig} from "../../../src/core/libraries/AgentConfig.sol";
import {Moves} from "../../../src/core/libraries/Moves.sol";
import {Value} from "../../../src/core/libraries/Value.sol";
import {Holding, Outcome} from "../../../src/interfaces/types/Outcome.sol";
import {MovesHarness} from "../../utils/Harnesses.sol";

/// @notice What the guard checks itself after the calls: the moves (tradable, the agent's direction, paid in cash,
/// unpriced ones only against cash, all one way) and the outcome's value. Two assets: STOCK (8 decimals, $100, at
/// index 0) and TOKEN (18 decimals, $25, at index 1); cash is USDC at $1.
contract JudgeTest is Test {
    /// @dev Monday 2026-11-30 13:20 UTC.
    uint256 internal constant NOW = 1_796_040_000;
    address internal constant CASH = address(0xCA54);
    address internal constant STOCK = address(0x5700c);
    address internal constant TOKEN = address(0x70ce);

    MovesHarness internal judge = new MovesHarness();

    // Moves.

    function test_aBuyPaidInCashIsOneMovePriced() public view {
        (uint256 moved, bool priced) = judge.checkMoves(input(1000e6, 900e6, 0, 1e8));
        assertEq(abi.encode(moved, priced), abi.encode(uint256(1), true));
    }

    function test_anAssetTheAgentMayNotTradeMovingIsRefused() public {
        Moves.Input memory i = input(1000e6, 900e6, 0, 1e8);
        i.assets[0].tradable = false;
        vm.expectRevert(abi.encodeWithSelector(Moves.NotTradable.selector, STOCK));
        judge.checkMoves(i);
    }

    function test_aBuyOnlyAgentSellingIsRefused() public {
        Moves.Input memory i = input(900e6, 1000e6, 1e8, 0);
        i.mode = AgentConfig.BUY;
        vm.expectRevert(abi.encodeWithSelector(Moves.WrongDirection.selector, STOCK));
        judge.checkMoves(i);
    }

    function test_aSellOnlyAgentBuyingIsRefused() public {
        Moves.Input memory i = input(1000e6, 900e6, 0, 1e8);
        i.mode = AgentConfig.SELL;
        vm.expectRevert(abi.encodeWithSelector(Moves.WrongDirection.selector, STOCK));
        judge.checkMoves(i);
    }

    function test_anAssetArrivingWithoutCashPaidIsRefused() public {
        vm.expectRevert(Moves.NoCashSide.selector);
        judge.checkMoves(input(1000e6, 1000e6, 0, 1e8));
    }

    function test_anAssetLeavingWithoutCashReceivedIsRefused() public {
        vm.expectRevert(Moves.NoCashSide.selector);
        judge.checkMoves(input(1000e6, 1000e6, 1e8, 0));
    }

    function test_aSwitchBetweenPricedAssetsIsTwoMoves() public view {
        Moves.Input memory i = input(1000e6, 1000e6, 1e8, 0);
        i.assets = assets(1e8, 0, 0, 4e18);
        (uint256 moved, bool priced) = judge.checkMoves(i);
        assertEq(abi.encode(moved, priced), abi.encode(uint256(2), true));
    }

    function test_anUnpricedBuyPaidInCashIsUnpriced() public view {
        Moves.Input memory i = input(1000e6, 900e6, 0, 1e8);
        i.assets[0].priced = false;
        (uint256 moved, bool priced) = judge.checkMoves(i);
        assertEq(abi.encode(moved, priced), abi.encode(uint256(1), false));
    }

    function test_twoUnpricedBuysPaidInCashPass() public view {
        Moves.Input memory i = input(1000e6, 800e6, 0, 0);
        i.assets = assets(0, 1e8, 0, 4e18);
        (i.assets[0].priced, i.assets[1].priced) = (false, false);
        (uint256 moved, bool priced) = judge.checkMoves(i);
        assertEq(abi.encode(moved, priced), abi.encode(uint256(2), false));
    }

    function test_anUnpricedAssetMovingWithAPricedOneIsRefused() public {
        Moves.Input memory i = input(1000e6, 800e6, 0, 0);
        i.assets = assets(0, 1e8, 0, 4e18);
        i.assets[1].priced = false;
        vm.expectRevert(abi.encodeWithSelector(Moves.UnpricedMove.selector, STOCK));
        judge.checkMoves(i);
    }

    function test_anUnpricedSwitchIsRefused() public {
        Moves.Input memory i = input(1000e6, 1000e6, 1e8, 0);
        i.assets = assets(1e8, 0, 0, 4e18);
        (i.assets[0].priced, i.assets[1].priced) = (false, false);
        vm.expectRevert(abi.encodeWithSelector(Moves.UnpricedMove.selector, STOCK));
        judge.checkMoves(i);
    }

    function test_anUnpricedSaleWithoutCashReceivedIsRefused() public {
        Moves.Input memory i = input(1000e6, 1000e6, 1e8, 0);
        i.assets[0].priced = false;
        vm.expectRevert(abi.encodeWithSelector(Moves.UnpricedMove.selector, STOCK));
        judge.checkMoves(i);
    }

    function test_nothingMovingIsNoMove() public view {
        (uint256 moved,) = judge.checkMoves(input(1000e6, 1000e6, 1e8, 1e8));
        assertEq(moved, 0);
    }

    // Values.

    function test_aBuyIsValuedWithItsLossAndSize() public view {
        // $100.50 for one share worth $100.
        Outcome memory outcome = judge.value(input(1000e6, 899.5e6, 0, 1e8), true);

        assertEq(outcome.totalBefore, 1000e18, "before: the cash");
        assertEq(outcome.totalAfter, 999.5e18, "after: the cash left and the share");
        assertEq(outcome.lost, 0.5e18, "lost");
        assertEq(outcome.traded, 100.5e18, "traded: the larger side");
        assertFalse(outcome.paused, "live");
        assertEq(
            abi.encode(outcome.holdings),
            abi.encode(_one(Holding(0, STOCK, 8, 0, 1e8, 100e18, 0))),
            "the holding, priced"
        );
    }

    function test_an18DecimalAssetIsValuedAtItsDecimals() public view {
        Moves.Input memory i = input(1000e6, 900e6, 0, 0);
        i.assets = assets(0, 0, 0, 4e18);

        Outcome memory outcome = judge.value(i, true);

        assertEq(outcome.totalAfter, 1000e18, "4 tokens at $25 and $900");
    }

    function test_cashIsValuedAtItsPrice() public view {
        Moves.Input memory i = input(1000e6, 1000e6, 1e8, 1e8);
        i.portfolio = true;
        i.cashPrice = 0.99e18;
        (i.cashUpdatedAt, i.cashOpen) = (NOW, true);

        Outcome memory outcome = judge.value(i, true);

        assertEq(outcome.totalBefore, 990e18 + 100e18);
    }

    function test_movedCashPricedPastThePausedAgeIsStale() public {
        Moves.Input memory i = input(1000e6, 900e6, 0, 1e8);
        (i.cashToken, i.cashUpdatedAt) = (CASH, NOW - 80 hours - 1);

        vm.expectRevert(abi.encodeWithSelector(Value.PricesStale.selector, CASH));
        judge.value(i, true);
    }

    function test_movedCashPricedPastTheLiveAgeIsPaused() public view {
        Moves.Input memory i = input(1000e6, 900e6, 0, 1e8);
        (i.cashToken, i.cashUpdatedAt) = (CASH, NOW - 26 hours - 1);

        assertTrue(judge.value(i, true).paused);
    }

    function test_movedCashInAClosedMarketIsRefusedWhenTheAgentWaits() public {
        Moves.Input memory i = input(1000e6, 900e6, 0, 1e8);
        (i.cashToken, i.cashOpen) = (CASH, false);
        i.prices.tradeWhilePaused = false;

        vm.expectRevert(abi.encodeWithSelector(Value.PausedTradingOff.selector, CASH));
        judge.value(i, true);
    }

    /// @dev A switch paying a fee: cash moved by the fee alone, which `measure` adds back, so its price still counts.
    function test_cashOnlyAFeeMovedIsStillJudged() public {
        Moves.Input memory i = input(1000e6, 1000e6, 1e8, 1e8);
        (i.cashToken, i.cashMoved, i.cashUpdatedAt) = (CASH, true, NOW - 80 hours - 1);

        vm.expectRevert(abi.encodeWithSelector(Value.PricesStale.selector, CASH));
        judge.value(i, true);
    }

    function test_aPriceDatedInTheFutureIsStale() public {
        Moves.Input memory i = input(1000e6, 900e6, 0, 1e8);
        (i.cashToken, i.cashUpdatedAt) = (CASH, NOW + 1);

        vm.expectRevert(abi.encodeWithSelector(Value.PricesStale.selector, CASH));
        judge.value(i, true);
    }

    /// @dev A switch moves no cash: its price adds nothing to what was lost or traded, however old.
    function test_unmovedCashIsValuedAtItsLastPriceHoweverOld() public view {
        Moves.Input memory i = input(1000e6, 1000e6, 1e8, 1e8);
        i.cashUpdatedAt = NOW - 30 days;

        assertEq(judge.value(i, true).totalBefore, 1000e18);
    }

    function test_aPriceOlderThanThePausedAgeIsStale() public {
        Moves.Input memory i = input(1000e6, 900e6, 0, 1e8);
        i.assets[0].updatedAt = NOW - 80 hours - 1;
        vm.expectRevert(abi.encodeWithSelector(Value.PricesStale.selector, STOCK));
        judge.value(i, true);
    }

    function test_noPriceIsStale() public {
        Moves.Input memory i = input(1000e6, 900e6, 0, 1e8);
        i.assets[0].price = 0;
        vm.expectRevert(abi.encodeWithSelector(Value.PricesStale.selector, STOCK));
        judge.value(i, true);
    }

    function test_aClosedMarketPausesTheTrade() public view {
        Moves.Input memory i = input(1000e6, 900e6, 0, 1e8);
        i.assets[0].open = false;
        assertTrue(judge.value(i, true).paused);
    }

    function test_aPriceOlderThanTheLiveAgePausesTheTrade() public view {
        Moves.Input memory i = input(1000e6, 900e6, 0, 1e8);
        i.assets[0].updatedAt = NOW - 26 hours - 1;
        assertTrue(judge.value(i, true).paused);
    }

    function test_aPausedTradeIsRefusedWhenTheAgentDoesntTradeThen() public {
        Moves.Input memory i = input(1000e6, 900e6, 0, 1e8);
        i.assets[0].open = false;
        i.prices.tradeWhilePaused = false;
        vm.expectRevert(abi.encodeWithSelector(Value.PausedTradingOff.selector, STOCK));
        judge.value(i, true);
    }

    function test_anUnmovedAssetOnAClosedMarketPausesNothing() public view {
        Moves.Input memory i = input(1000e6, 900e6, 0, 1e8);
        i.portfolio = true;
        i.assets = assets(0, 1e8, 4e18, 4e18);
        i.assets[1].open = false;
        i.prices.tradeWhilePaused = false;

        Outcome memory outcome = judge.value(i, true);

        assertFalse(outcome.paused);
        assertEq(outcome.holdings.length, 2, "both valued in the portfolio scope");
    }

    function test_theTradedScopeLeavesAnUnmovedAssetUnpriced() public view {
        Moves.Input memory i = input(1000e6, 900e6, 0, 1e8);
        i.assets = assets(0, 1e8, 4e18, 4e18);
        i.assets[1].price = 0;

        Outcome memory outcome = judge.value(i, true);

        assertEq(outcome.holdings.length, 1, "only the bought asset");
        assertEq(outcome.totalAfter, 900e18 + 100e18, "the unmoved asset counts in neither total");
    }

    function test_thePortfolioScopeValuesAStaleHeldAssetItDidntMoveAtItsLastPrice() public view {
        Moves.Input memory i = input(1000e6, 900e6, 0, 1e8);
        i.portfolio = true;
        i.assets = assets(0, 1e8, 4e18, 4e18);
        i.assets[1].updatedAt = NOW - 30 days;

        Outcome memory outcome = judge.value(i, true);

        assertEq(outcome.totalAfter, 900e18 + 100e18 + 100e18, "the held asset at its last price");
        assertEq(abi.encode(outcome.lost, outcome.traded, outcome.paused), abi.encode(0, 100e18, false));
    }

    function test_thePortfolioScopeRefusesAHeldAssetWithNoPrice() public {
        Moves.Input memory i = input(1000e6, 900e6, 0, 1e8);
        i.portfolio = true;
        i.assets = assets(0, 1e8, 4e18, 4e18);
        i.assets[1].price = 0;
        vm.expectRevert(abi.encodeWithSelector(Value.PricesStale.selector, TOKEN));
        judge.value(i, true);
    }

    function test_anUnpricedOperationCarriesOnlyTheMovedBalances() public view {
        Moves.Input memory i = input(1000e6, 900e6, 0, 1e8);
        i.assets = assets(0, 1e8, 4e18, 4e18);
        i.assets[0].price = 0;

        Outcome memory outcome = judge.value(i, false);

        assertFalse(outcome.priced, "unpriced");
        assertEq(abi.encode(outcome.holdings), abi.encode(_one(Holding(0, STOCK, 8, 0, 1e8, 0, 0))), "the move only");
        assertEq(outcome.totalBefore + outcome.totalAfter + outcome.lost + outcome.traded, 0, "no value");
    }

    function test_whatNeedsAPrice() public view {
        Moves.Input memory i = input(0, 0, 0, 0);
        Moves.Asset memory never = input(0, 0, 0, 0).assets[0];
        Moves.Asset memory heldStill = input(0, 0, 1, 1).assets[0];
        Moves.Asset memory moved = input(0, 0, 0, 1).assets[0];

        assertFalse(judge.needsPrice(i, never), "never held");
        assertFalse(judge.needsPrice(i, heldStill), "held still, traded scope");
        assertTrue(judge.needsPrice(i, moved), "moved");
        i.portfolio = true;
        assertTrue(judge.needsPrice(i, heldStill), "held still, portfolio scope");
        heldStill.priced = false;
        assertFalse(judge.needsPrice(i, heldStill), "unpriced, held still, portfolio scope");
    }

    /// @dev Cash before and after, and STOCK's balance before and after, both ways, every price live and open.
    function input(uint256 cashBefore, uint256 cashAfter, uint256 before, uint256 afterward)
        internal
        pure
        returns (Moves.Input memory i)
    {
        i.mode = AgentConfig.BOTH;
        i.prices = AgentConfig.Prices(true, 26 hours, 80 hours);
        i.cashBefore = cashBefore;
        i.cashAfter = cashAfter;
        i.cashMoved = cashAfter != cashBefore;
        i.cashDecimals = 6;
        i.cashPrice = 1e18;
        (i.cashUpdatedAt, i.cashOpen) = (NOW, true);
        i.time = NOW;
        i.assets = new Moves.Asset[](1);
        i.assets[0] = Moves.Asset(0, STOCK, 8, true, true, 0, before, afterward, 100e18, NOW, true);
    }

    /// @dev STOCK and TOKEN with their balances before and after.
    function assets(uint256 stockBefore, uint256 stockAfter, uint256 tokenBefore, uint256 tokenAfter)
        internal
        pure
        returns (Moves.Asset[] memory list)
    {
        list = new Moves.Asset[](2);
        list[0] = Moves.Asset(0, STOCK, 8, true, true, 0, stockBefore, stockAfter, 100e18, NOW, true);
        list[1] = Moves.Asset(1, TOKEN, 18, true, true, 0, tokenBefore, tokenAfter, 25e18, NOW, true);
    }

    function _one(Holding memory holding) private pure returns (Holding[] memory list) {
        list = new Holding[](1);
        list[0] = holding;
    }
}
