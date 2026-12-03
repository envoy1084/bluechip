// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {UserOpCalls} from "namera/policies/lib/UserOpCalls.sol";

import {TradeGuard} from "../../../../src/core/TradeGuard.sol";
import {AgentConfig} from "../../../../src/core/libraries/AgentConfig.sol";
import {Allowances} from "../../../../src/core/libraries/Allowances.sol";
import {Catalog} from "../../../../src/core/libraries/Catalog.sol";
import {Moves} from "../../../../src/core/libraries/Moves.sol";
import {Prices} from "../../../../src/core/libraries/Prices.sol";
import {TokenReads} from "../../../../src/core/libraries/TokenReads.sol";
import {Value} from "../../../../src/core/libraries/Value.sol";
import {IPriceSource} from "../../../../src/interfaces/IPriceSource.sol";
import {Outcome} from "../../../../src/interfaces/types/Outcome.sol";
import {StandardRules} from "../../../../src/rules/StandardRules.sol";
import {FairPrice} from "../../../../src/rules/standard/FairPrice.sol";
import {TradeSize} from "../../../../src/rules/standard/TradeSize.sol";
import {GuardTest} from "../../../utils/GuardTest.sol";
import {Rules} from "../../../utils/Rules.sol";
import {TestOutcomeRecorder} from "../../../utils/StandIns.sol";
import {TradeCalls} from "../../../utils/TradeCalls.sol";

/// @notice The guard around the calls: what it measures and refuses itself (allowances left, cash out for nothing,
/// assets the agent may not move, the daily cash budget, stale or paused prices, unpriced moves), how it prices each
/// kind of asset, and that the agent's rule sets judge the outcome.
contract ExecutionTest is GuardTest {
    /// @dev Saturday 2026-12-05 at noon.
    uint256 internal constant SATURDAY = 1_796_472_000;

    function setUp() public override {
        super.setUp();
        configure(trader());
    }

    function test_aFairBuyPassesAndIsChargedToTheDay() public {
        run(buy(address(stocks[0]), 100.5e6, 1e8));

        assertEq(stocks[0].balanceOf(account), 1e8, "bought");
        assertEq(guard.spent(AGENT, hook, account, NOW), 100.5e6, "the day charged");
    }

    function test_aSaleChargesNothing() public {
        stocks[0].mint(account, 1e8);
        run(sell(address(stocks[0]), 1e8, 100e6));
        assertEq(guard.spent(AGENT, hook, account, NOW), 0);
    }

    function test_aRuleSetsRefusalRevertsWithItsError() public {
        bytes memory context = pre(buy(address(stocks[0]), 103e6, 1e8));
        vm.expectRevert(FairPrice.UnfairPrice.selector);
        post(context);
    }

    function test_cashSpentPastTheDayIsRefused() public {
        configure(withDailyCash(trader(), 150e6));
        run(buy(address(stocks[0]), 100e6, 1e8));

        bytes memory context = pre(buy(address(stocks[0]), 100e6, 1e8));
        vm.expectRevert(TradeGuard.OverDailyCash.selector);
        post(context);
    }

    function test_anAllowanceLeftIsRefused() public {
        UserOpCalls.Call[] memory calls = buy(address(stocks[0]), 100e6, 1e8);
        calls[0] = TradeCalls.approve(address(usdc), address(router), 150e6);

        bytes memory context = pre(calls);
        vm.expectRevert(
            abi.encodeWithSelector(
                Allowances.AllowanceLeft.selector,
                address(usdc),
                abi.encodeWithSelector(usdc.allowance.selector, account, address(router))
            )
        );
        post(context);
    }

    /// @dev Bytes after the approval's two words, which the token's decoder ignores, still make it an approval.
    function test_anAllowanceLeftByAPaddedApprovalIsRefused() public {
        UserOpCalls.Call[] memory calls = buy(address(stocks[0]), 100e6, 1e8);
        calls[0].data = abi.encodePacked(abi.encodeCall(usdc.approve, (address(router), 150e6)), uint256(0));

        bytes memory context = pre(calls);
        vm.expectRevert(
            abi.encodeWithSelector(
                Allowances.AllowanceLeft.selector,
                address(usdc),
                abi.encodeWithSelector(usdc.allowance.selector, account, address(router))
            )
        );
        post(context);
    }

    function test_cashLeavingWithNothingBackIsRefused() public {
        UserOpCalls.Call[] memory calls = new UserOpCalls.Call[](1);
        calls[0] = UserOpCalls.Call(address(usdc), 0, abi.encodeCall(usdc.transfer, (makeAddr("someone"), 1e6)));

        bytes memory context = pre(calls);
        vm.expectRevert(TradeGuard.CashWithoutAsset.selector);
        post(context);
    }

    function test_anOperationMovingNothingRunsNoRule() public {
        AgentConfig.Init memory init = withRules(trader(), Rules.tradeSize(1e30, 1e30));
        init.mode = AgentConfig.BUY;
        configure(init);
        UserOpCalls.Call[] memory calls = new UserOpCalls.Call[](1);
        calls[0] = TradeCalls.approve(address(usdc), address(router), 0);
        run(calls);
    }

    function test_aStockHeldButNotTradableMovingIsRefused() public {
        configure(withScope(trader(), AgentConfig.PORTFOLIO));
        stocks[2].mint(account, 1e8);

        bytes memory context = pre(sell(address(stocks[2]), 1e8, 50e6));
        vm.expectRevert(abi.encodeWithSelector(Moves.NotTradable.selector, address(stocks[2])));
        post(context);
    }

    function test_theTradedScopeNeverReadsAStockTheAgentOnlyHolds() public {
        stocks[2].setUnreadable(true);
        run(buy(address(stocks[0]), 100e6, 1e8));
    }

    function test_thePortfolioScopeValuesAStockItHoldsAtItsLastPriceHoweverOld() public {
        configure(withScope(trader(), AgentConfig.PORTFOLIO));
        stocks[0].mint(account, 1e8);
        stocks[2].mint(account, 1e8);
        feeds[2].set(50e8, NOW - 5 days, NOW - 5 days);

        run(sell(address(stocks[0]), 1e8, 100e6));

        assertEq(stocks[0].balanceOf(account), 0, "sold while another stock's feed is days old");
    }

    function test_thePortfolioScopeRefusesAStockItHoldsWhoseFeedReverts() public {
        configure(withScope(trader(), AgentConfig.PORTFOLIO));
        stocks[0].mint(account, 1e8);
        stocks[2].mint(account, 1e8);
        feeds[2].setUnreadable(true);

        bytes memory context = pre(sell(address(stocks[0]), 1e8, 100e6));
        vm.expectRevert(abi.encodeWithSelector(TokenReads.ReadFailed.selector, address(feeds[2])));
        post(context);
    }

    function test_thePortfolioScopeRefusesAStockItHoldsWithNoPrice() public {
        configure(withScope(trader(), AgentConfig.PORTFOLIO));
        stocks[0].mint(account, 1e8);
        stocks[2].mint(account, 1e8);
        feeds[2].set(0, NOW, NOW);

        bytes memory context = pre(sell(address(stocks[0]), 1e8, 100e6));
        vm.expectRevert(abi.encodeWithSelector(Prices.PriceUnavailable.selector, address(stocks[2])));
        post(context);
    }

    function test_aStaleStockThatMovesIsRefused() public {
        configure(withScope(trader(), AgentConfig.PORTFOLIO));
        stocks[0].mint(account, 1e8);
        feeds[0].set(100e8, NOW - 81 hours, NOW - 81 hours);

        bytes memory context = pre(sell(address(stocks[0]), 1e8, 100e6));
        vm.expectRevert(abi.encodeWithSelector(Value.PricesStale.selector, address(stocks[0])));
        post(context);
    }

    function test_aSequencerDownRefusesAPricedTrade() public {
        sequencer.set(1, NOW - 2 hours, NOW);

        bytes memory context = pre(buy(address(stocks[0]), 100e6, 1e8));
        vm.expectRevert(Prices.SequencerDown.selector);
        post(context);
    }

    function test_aWeekendPausesAUsEquitysTrade() public {
        vm.warp(SATURDAY);
        feeds[0].set(100e8, SATURDAY - 1 days, SATURDAY - 1 days);
        configure(withTradeWhilePaused(trader(), false));

        bytes memory context = pre(buy(address(stocks[0]), 100e6, 1e8));
        vm.expectRevert(abi.encodeWithSelector(Value.PausedTradingOff.selector, address(stocks[0])));
        post(context);
    }

    function test_aSourcedAssetIsValuedAtItsSourcesPriceAndDecimals() public {
        configure(withSourced(trader()));
        // 4 tokens of 18 decimals at $25: $100 for $100.
        run(buy(address(sourced), 100e6, 4e18));
        assertEq(sourced.balanceOf(account), 4e18);
    }

    function test_aPriceUpdateInTheOperationIsWhatTheGuardReads() public {
        configure(withSourced(trader()));
        source.set(address(sourced), 30e18, NOW, true);
        UserOpCalls.Call[] memory trade = buy(address(sourced), 100e6, 4e18);
        UserOpCalls.Call[] memory calls = new UserOpCalls.Call[](3);
        calls[0] = UserOpCalls.Call(
            address(source), 0, abi.encodeCall(IPriceSource.update, (abi.encode(address(sourced), 25e18, NOW)))
        );
        (calls[1], calls[2]) = (trade[0], trade[1]);

        run(calls);

        assertEq(source.updates(), 1, "the report posted");
    }

    function test_anUnpricedBuyPassesTheValueRulesAndIsChargedToTheDay() public {
        configure(withUnpriced(trader()));
        run(buy(address(unpriced), 1000e6, 1e8));

        assertEq(unpriced.balanceOf(account), 1e8, "bought, whatever its price");
        assertEq(guard.spent(AGENT, hook, account, NOW), 1000e6, "the day charged");
    }

    /// @dev Validation reads the legs' buys as their adapters read them; an opaque route may spend more on one asset
    /// than it names, so execution checks the cash that left. Two buys that validation would refuse together, run.
    function test_cashOverTheMostPerOperationIsRefusedWhateverTheRoutesBought() public {
        UserOpCalls.Call[] memory a = buy(address(stocks[0]), 600e6, 6e8);
        UserOpCalls.Call[] memory b = buy(address(stocks[1]), 600e6, 3e8);

        bytes memory context = pre(TradeCalls.pairs(a[0], a[1], b[0], b[1]));
        vm.expectRevert(TradeGuard.OverMaxCash.selector);
        post(context);
    }

    function test_anUnpricedBuyIsStillBoundedByTheDay() public {
        configure(withDailyCash(withUnpriced(trader()), 500e6));
        bytes memory context = pre(buy(address(unpriced), 501e6, 1e8));
        vm.expectRevert(TradeGuard.OverDailyCash.selector);
        post(context);
    }

    function test_anUnpricedAndAPricedAssetMovingTogetherAreRefused() public {
        configure(withUnpriced(trader()));
        UserOpCalls.Call[] memory a = buy(address(unpriced), 100e6, 1e8);
        UserOpCalls.Call[] memory b = buy(address(stocks[0]), 100e6, 1e8);

        bytes memory context = pre(TradeCalls.pairs(a[0], a[1], b[0], b[1]));
        vm.expectRevert(abi.encodeWithSelector(Moves.UnpricedMove.selector, address(stocks[0])));
        post(context);
    }

    function test_aBuyOfOneStockIsJudgedByEveryRuleSet() public {
        AgentConfig.Init memory init = trader();
        AgentConfig.RuleSet[] memory sets = new AgentConfig.RuleSet[](2);
        sets[0] = init.ruleSets[0];
        sets[1] = AgentConfig.RuleSet(address(new StandardRulesCopy()), Rules.tradeSize(5e18, 50e18));
        init.ruleSets = sets;
        configure(init);

        bytes memory context = pre(buy(address(stocks[0]), 100e6, 1e8));
        vm.expectRevert(abi.encodeWithSelector(TradeSize.OverTradeSize.selector, address(stocks[0])));
        post(context);
    }

    function test_anotherCallerOfPostCheckChargesOnlyItsOwnLedger() public {
        bytes memory context = pre(buy(address(stocks[0]), 100e6, 1e8));
        vm.prank(makeAddr("not the hook"));
        guard.postCheck(SESSION, account, context);

        assertEq(guard.spent(AGENT, hook, account, NOW), 0, "the hook's ledger untouched");
        assertEq(guard.spent(AGENT, makeAddr("not the hook"), account, NOW), 100e6, "the caller's own ledger charged");
    }

    // Helpers.

    function withSourced(AgentConfig.Init memory init) internal pure returns (AgentConfig.Init memory) {
        init.assets[2] = SOURCED;
        init.tradable = 0x7;
        return init;
    }

    function withScope(AgentConfig.Init memory init, uint8 scope) internal pure returns (AgentConfig.Init memory) {
        init.scope = scope;
        return init;
    }

    function withDailyCash(AgentConfig.Init memory init, uint128 dailyCash)
        internal
        pure
        returns (AgentConfig.Init memory)
    {
        init.dailyCash = dailyCash;
        return init;
    }

    function withTradeWhilePaused(AgentConfig.Init memory init, bool value)
        internal
        pure
        returns (AgentConfig.Init memory)
    {
        init.prices.tradeWhilePaused = value;
        return init;
    }

    function withRules(AgentConfig.Init memory init, bytes memory list)
        internal
        view
        returns (AgentConfig.Init memory)
    {
        init.ruleSets[0] = AgentConfig.RuleSet(address(rules), list);
        return init;
    }

    function test_theRulesSeeACashLikeAssetsFlag() public {
        Catalog.Init memory init = catalogInit();
        init.assets[STOCK0].flags = Catalog.CASH_LIKE;
        TestOutcomeRecorder recorder = new TestOutcomeRecorder();
        AgentConfig.Init memory agent = trader();
        agent.catalog = catalogs.publish(abi.encode(init));
        agent.mode = AgentConfig.BUY;
        agent.ruleSets[0] = AgentConfig.RuleSet(address(recorder), "");
        configure(agent);

        run(buy(address(stocks[0]), 100e6, 1e8));

        Outcome memory outcome = abi.decode(recorder.encoded(), (Outcome));
        assertEq(outcome.holdings[0].flags, Catalog.CASH_LIKE);
    }
}

/// @dev A second deployment of the standard rules: another rule set at another address.
contract StandardRulesCopy is StandardRules {}
