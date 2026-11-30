// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {VmSafe} from "forge-std/Vm.sol";

import {IPolicy} from "namera/policies/interfaces/IPolicy.sol";

import {GuardConfig} from "../../../src/lib/GuardConfig.sol";
import {FairPrice} from "../../../src/rules/FairPrice.sol";
import {Rebalance} from "../../../src/rules/Rebalance.sol";
import {SlippageBudget} from "../../../src/rules/SlippageBudget.sol";
import {StockCap} from "../../../src/rules/StockCap.sol";
import {StopLossFloor} from "../../../src/rules/StopLossFloor.sol";
import {TradeSize} from "../../../src/rules/TradeSize.sol";
import {TradeGuardTest} from "../../utils/TradeGuardTest.sol";

/// @notice What the owner may sign for the guard, refused at configure rather than on a trade, and how each
/// configuration is stored once by its bytes.
contract TradeGuardConfigureTest is TradeGuardTest {
    // The configuration's shape.

    function test_anotherVersionIsRefused() public {
        GuardConfig.Init memory init = tradeRules();
        init.version = 2;

        expectRefused(init, abi.encodeWithSelector(GuardConfig.UnsupportedVersion.selector, uint8(2)));
    }

    function test_anUnknownModeIsRefused() public {
        GuardConfig.Init memory init = tradeRules();
        init.mode = 4;

        expectRefused(init, abi.encodeWithSelector(GuardConfig.InvalidMode.selector, uint8(4)));
    }

    function test_anUnknownScopeIsRefused() public {
        GuardConfig.Init memory init = tradeRules();
        init.scope = 2;

        expectRefused(init, abi.encodeWithSelector(GuardConfig.InvalidScope.selector, uint8(2)));
    }

    function test_aLivePriceAgeOverThePausedOneIsRefused() public {
        GuardConfig.Init memory init = tradeRules();
        init.prices.liveAge = init.prices.pausedAge + 1;

        expectRefused(init, abi.encodeWithSelector(GuardConfig.InvalidPriceAges.selector));
    }

    function test_moreThan32MarketsAreRefused() public {
        GuardConfig.Init memory init = tradeRules();
        init.markets = new GuardConfig.Market[](33);
        for (uint256 i = 0; i < init.markets.length; ++i) {
            init.markets[i] = GuardConfig.Market(address(uint160(0x1000 + i)), address(feeds[0]), true);
        }

        expectRefused(init, abi.encodeWithSelector(GuardConfig.TooManyMarkets.selector));
    }

    function test_usdcAsAMarketIsRefused() public {
        GuardConfig.Init memory init = tradeRules();
        init.markets[1].token = address(usdc);

        expectRefused(init, abi.encodeWithSelector(GuardConfig.InvalidMarket.selector, address(usdc)));
    }

    function test_aMarketWithoutAFeedIsRefused() public {
        GuardConfig.Init memory init = tradeRules();
        init.markets[1].feed = address(0);

        expectRefused(init, abi.encodeWithSelector(GuardConfig.InvalidMarket.selector, address(stocks[1])));
    }

    function test_aMarketListedTwiceIsRefused() public {
        GuardConfig.Init memory init = tradeRules();
        init.markets[3].token = address(stocks[0]);

        expectRefused(init, abi.encodeWithSelector(GuardConfig.InvalidMarket.selector, address(stocks[0])));
    }

    function test_marketsOutOfTokenOrderAreRefused() public {
        GuardConfig.Init memory init = tradeRules();
        (init.markets[1], init.markets[2]) = (init.markets[2], init.markets[1]);

        expectRefused(init, abi.encodeWithSelector(GuardConfig.InvalidMarket.selector, address(stocks[1])));
    }

    // Rules.

    function test_aRuleListedTwiceIsRefused() public {
        GuardConfig.Init memory init = tradeRules();
        init.rules[2] = init.rules[0];

        expectRefused(init, abi.encodeWithSelector(GuardConfig.InvalidRule.selector, GuardConfig.TRADE_SIZE));
    }

    function test_anUnknownRuleIsRefused() public {
        GuardConfig.Init memory init = tradeRules();
        init.rules[0] = GuardConfig.Rule(8, "");

        expectRefused(init, abi.encodeWithSelector(GuardConfig.InvalidRule.selector, uint8(8)));
    }

    function test_aSmallestTradeOverTheLargestIsRefused() public {
        GuardConfig.Init memory init = tradeRules();
        init.rules[0] = GuardConfig.Rule(GuardConfig.TRADE_SIZE, abi.encode(TradeSize.Config(100e6, 99e6)));

        expectRefused(init, abi.encodeWithSelector(GuardConfig.InvalidRule.selector, GuardConfig.TRADE_SIZE));
    }

    function test_aCollarOverAllOfTheTradeIsRefused() public {
        GuardConfig.Init memory init = tradeRules();
        init.rules[1] = GuardConfig.Rule(GuardConfig.FAIR_PRICE, abi.encode(FairPrice.Config(10_001, 50)));

        expectRefused(init, abi.encodeWithSelector(GuardConfig.InvalidRule.selector, GuardConfig.FAIR_PRICE));
    }

    function test_aSlippageWindowOfZeroIsRefused() public {
        GuardConfig.Init memory init = tradeRules();
        init.rules[2] = GuardConfig.Rule(GuardConfig.SLIPPAGE_BUDGET, abi.encode(SlippageBudget.Config(40e6, 0)));

        expectRefused(init, abi.encodeWithSelector(GuardConfig.InvalidRule.selector, GuardConfig.SLIPPAGE_BUDGET));
    }

    function test_floorsForFewerStocksThanTheMarketsAreRefused() public {
        GuardConfig.Init memory init = tradeRules();
        init.rules[0] =
            GuardConfig.Rule(GuardConfig.STOP_LOSS_FLOOR, abi.encode(StopLossFloor.Config(new uint64[](STOCKS - 1))));

        expectRefused(init, abi.encodeWithSelector(GuardConfig.InvalidRule.selector, GuardConfig.STOP_LOSS_FLOOR));
    }

    function test_targetsForFewerStocksThanTheMarketsAreRefused() public {
        GuardConfig.Init memory init = portfolio();
        Rebalance.Config memory targets;
        targets.targetBps = new uint16[](STOCKS - 1);
        init.rules[2] = GuardConfig.Rule(GuardConfig.REBALANCE, abi.encode(targets));

        expectRefused(init, abi.encodeWithSelector(GuardConfig.InvalidRule.selector, GuardConfig.REBALANCE));
    }

    // Scope.

    function test_theTradedScopeWithAStockCapIsRefused() public {
        GuardConfig.Init memory init = tradeRules();
        init.rules[0] = GuardConfig.Rule(GuardConfig.STOCK_CAP, abi.encode(StockCap.Config(3000)));

        expectRefused(init, abi.encodeWithSelector(GuardConfig.ScopeTooNarrow.selector, GuardConfig.STOCK_CAP));
    }

    function test_theTradedScopeWithACashReserveIsRefused() public {
        GuardConfig.Init memory init = portfolio();
        init.scope = GuardConfig.TRADED;

        expectRefused(init, abi.encodeWithSelector(GuardConfig.ScopeTooNarrow.selector, GuardConfig.STOCK_CAP));
    }

    function test_theTradedScopeWithARebalanceIsRefused() public {
        GuardConfig.Init memory init = tradeRules();
        Rebalance.Config memory targets;
        targets.targetBps = new uint16[](STOCKS);
        init.rules[0] = GuardConfig.Rule(GuardConfig.REBALANCE, abi.encode(targets));

        expectRefused(init, abi.encodeWithSelector(GuardConfig.ScopeTooNarrow.selector, GuardConfig.REBALANCE));
    }

    // Aggregators.

    function test_anAggregatorWithoutTheFairPriceRuleIsRefused() public {
        expectRefused(
            without(GuardConfig.FAIR_PRICE),
            abi.encodeWithSelector(GuardConfig.MissingRule.selector, GuardConfig.FAIR_PRICE)
        );
    }

    function test_anAggregatorWithoutTheSlippageBudgetIsRefused() public {
        expectRefused(
            without(GuardConfig.SLIPPAGE_BUDGET),
            abi.encodeWithSelector(GuardConfig.MissingRule.selector, GuardConfig.SLIPPAGE_BUDGET)
        );
    }

    function test_anAggregatorWithoutTheTradeSizeRuleIsRefused() public {
        expectRefused(
            without(GuardConfig.TRADE_SIZE),
            abi.encodeWithSelector(GuardConfig.MissingRule.selector, GuardConfig.TRADE_SIZE)
        );
    }

    function test_noAggregatorNeedsNoSlippageBudget() public {
        GuardConfig.Init memory init = without(GuardConfig.SLIPPAGE_BUDGET);
        init.opaqueSpenders = new address[](0);

        configure(SESSION, init);
    }

    function test_withoutAnAggregatorTheFairPriceRuleIsStillRequired() public {
        GuardConfig.Init memory init = without(GuardConfig.FAIR_PRICE);
        init.opaqueSpenders = new address[](0);

        expectRefused(init, abi.encodeWithSelector(GuardConfig.MissingRule.selector, GuardConfig.FAIR_PRICE));
    }

    function test_withoutAnAggregatorTheTradeSizeRuleIsStillRequired() public {
        GuardConfig.Init memory init = without(GuardConfig.TRADE_SIZE);
        init.opaqueSpenders = new address[](0);

        expectRefused(init, abi.encodeWithSelector(GuardConfig.MissingRule.selector, GuardConfig.TRADE_SIZE));
    }

    // Storing configurations.

    function test_anUnconfiguredSessionReverts() public {
        bytes32 unknown = keccak256("never configured");
        vm.expectRevert(abi.encodeWithSelector(IPolicy.PolicyNotInitialized.selector, unknown, multiplexer, account));
        begin(unknown, approval(address(usdc)));
    }

    function test_aRenewalWithTheSameConfigurationDeploysNothing() public {
        configure(SESSION, tradeRules());
        address first = guard.configOf(SESSION, multiplexer, account);
        bytes32 renewal = keccak256("session, renewed");

        vm.startStateDiffRecording();
        configure(renewal, tradeRules());
        VmSafe.AccountAccess[] memory accesses = vm.stopAndReturnStateDiff();

        assertEq(guard.configOf(renewal, multiplexer, account), first, "the same data contract");
        for (uint256 i = 0; i < accesses.length; ++i) {
            assertTrue(accesses[i].kind != VmSafe.AccountAccessKind.Create, "no contract created");
        }
    }

    function test_aChangedConfigurationGetsItsOwnDataContract() public {
        configure(SESSION, tradeRules());
        address before = guard.configOf(SESSION, multiplexer, account);
        configure(SESSION, portfolio());

        assertTrue(guard.configOf(SESSION, multiplexer, account) != before);
    }

    function expectRefused(GuardConfig.Init memory init, bytes memory reason) internal {
        vm.expectRevert(reason);
        vm.prank(multiplexer);
        guard.initializeWithMultiplexer(account, keccak256("refused"), abi.encode(init));
    }

    /// @dev The trade-rules agent, allowed an aggregator, without the rule of `kind`.
    function without(uint8 kind) internal view returns (GuardConfig.Init memory init) {
        init = tradeRules();
        GuardConfig.Rule[] memory rules = new GuardConfig.Rule[](init.rules.length - 1);
        uint256 kept = 0;
        for (uint256 i = 0; i < init.rules.length; ++i) {
            if (init.rules[i].kind != kind) rules[kept++] = init.rules[i];
        }
        init.rules = rules;
    }
}
