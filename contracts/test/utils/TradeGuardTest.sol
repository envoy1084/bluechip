// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {Test} from "forge-std/Test.sol";

import {UserOpCalls} from "namera/policies/lib/UserOpCalls.sol";

import {TradeGuard} from "../../src/TradeGuard.sol";
import {GuardConfig} from "../../src/lib/GuardConfig.sol";
import {Outcome} from "../../src/lib/Outcome.sol";
import {CashReserve} from "../../src/rules/CashReserve.sol";
import {FairPrice} from "../../src/rules/FairPrice.sol";
import {SlippageBudget} from "../../src/rules/SlippageBudget.sol";
import {StockCap} from "../../src/rules/StockCap.sol";
import {TradeSize} from "../../src/rules/TradeSize.sol";
import {TestFeed, TestToken} from "./StandIns.sol";
import {TradeCalls} from "./TradeCalls.sol";

/// @notice `TradeGuard` called as `SessionHook` calls it, around a trade the test makes by moving balances, for one
/// account holding $1,000 of USDC, 2 shares of stock 0 and 1 of stock 1 (every stock at $100). Stocks 0 to 2 are
/// tradable; stock 3 is valued only.
abstract contract TradeGuardTest is Test {
    /// @dev Monday 2026-11-30 13:20 UTC.
    uint256 internal constant NOW = 1_796_040_000;
    uint256 internal constant STOCKS = 4;
    int256 internal constant PRICE = 100e8;

    bytes32 internal constant SESSION = keccak256("session");
    bytes32 internal constant AGENT = keccak256("agent");

    TradeGuard internal guard;
    TestToken internal usdc;
    TestFeed internal sequencer;
    TestToken[STOCKS] internal stocks;
    TestFeed[STOCKS] internal feeds;

    address internal multiplexer = makeAddr("session hook");
    address internal account = makeAddr("account");
    address internal router = makeAddr("router");
    address internal kyberRouter = makeAddr("kyber router");

    function setUp() public virtual {
        vm.warp(NOW);
        usdc = new TestToken("USDC", 6);
        sequencer = new TestFeed();
        sequencer.set(0, NOW - 2 hours, NOW - 2 hours);
        guard = new TradeGuard(address(usdc), address(sequencer), 1 hours);
        for (uint256 i = 0; i < STOCKS; ++i) {
            stocks[i] = new TestToken(string.concat("STOCK", vm.toString(i)), 8);
            feeds[i] = new TestFeed();
            feeds[i].set(PRICE, NOW - 60, NOW - 60);
        }
        // A guard lists its markets in ascending token order: stock `i` is market `i`.
        for (uint256 i = 1; i < STOCKS; ++i) {
            for (uint256 j = i; j > 0 && address(stocks[j]) < address(stocks[j - 1]); --j) {
                (stocks[j], stocks[j - 1]) = (stocks[j - 1], stocks[j]);
            }
        }
        usdc.mint(account, 1000e6);
        stocks[0].mint(account, 2e8);
        stocks[1].mint(account, 1e8);
    }

    // Agents.

    function markets() internal view returns (GuardConfig.Market[] memory list) {
        list = new GuardConfig.Market[](STOCKS);
        for (uint256 i = 0; i < STOCKS; ++i) {
            list[i] = GuardConfig.Market(address(stocks[i]), address(feeds[i]), i < 3);
        }
    }

    /// @notice A trader with trade rules only, in the traded scope: trades of $5 to $1,000, a 1% collar (0.5% paused),
    /// $40 of slippage a week; allowed an aggregator.
    function tradeRules() internal view returns (GuardConfig.Init memory init) {
        init.version = GuardConfig.VERSION;
        init.mode = Outcome.BOTH;
        init.scope = GuardConfig.TRADED;
        init.prices = Outcome.Prices({tradeWhilePaused: false, liveAge: 26 hours, pausedAge: 80 hours});
        init.markets = markets();
        init.rules = new GuardConfig.Rule[](3);
        init.rules[0] = GuardConfig.Rule(GuardConfig.TRADE_SIZE, abi.encode(TradeSize.Config(5e6, 1000e6)));
        init.rules[1] = GuardConfig.Rule(GuardConfig.FAIR_PRICE, abi.encode(FairPrice.Config(100, 50)));
        init.rules[2] = GuardConfig.Rule(GuardConfig.SLIPPAGE_BUDGET, abi.encode(SlippageBudget.Config(40e6, 7 days)));
        init.opaqueSpenders = new address[](1);
        init.opaqueSpenders[0] = kyberRouter;
        init.agent = AGENT;
    }

    /// @notice A stock picker in the portfolio scope: the trade rules, at most 30% in one stock, 10% kept in cash.
    function portfolio() internal view returns (GuardConfig.Init memory init) {
        init = tradeRules();
        init.scope = GuardConfig.PORTFOLIO;
        GuardConfig.Rule[] memory rules = new GuardConfig.Rule[](5);
        rules[0] = init.rules[0];
        rules[1] = init.rules[1];
        rules[2] = GuardConfig.Rule(GuardConfig.STOCK_CAP, abi.encode(StockCap.Config(3000)));
        rules[3] = GuardConfig.Rule(GuardConfig.CASH_RESERVE, abi.encode(CashReserve.Config(1000)));
        rules[4] = init.rules[2];
        init.rules = rules;
    }

    function configure(bytes32 id, GuardConfig.Init memory init) internal {
        vm.prank(multiplexer);
        guard.initializeWithMultiplexer(account, id, abi.encode(init));
    }

    // Operations: `preCheck`, the balances the test moves, `postCheck`.

    /// @notice `preCheck` for an operation making `calls` (its approvals are what `postCheck` checks).
    function begin(bytes32 id, UserOpCalls.Call[] memory calls) internal returns (bytes memory context) {
        vm.prank(multiplexer);
        return guard.preCheck(id, account, TradeCalls.execute(calls, NOW));
    }

    function begin() internal returns (bytes memory) {
        return begin(SESSION, approval(address(usdc)));
    }

    function finish(bytes32 id, bytes memory context) internal {
        vm.prank(multiplexer);
        guard.postCheck(id, account, context);
    }

    function finish(bytes memory context) internal {
        finish(SESSION, context);
    }

    /// @notice One approval of `token` to the router (spent, so its allowance is 0 when the check runs).
    function approval(address token) internal view returns (UserOpCalls.Call[] memory calls) {
        calls = new UserOpCalls.Call[](1);
        calls[0] = TradeCalls.approve(token, router, 1);
    }

    /// @notice A buy of `shares` of stock `index` for `cost` USDC, as a swap moves the balances.
    function buy(uint256 index, uint256 cost, uint256 shares) internal {
        usdc.burn(account, cost);
        stocks[index].mint(account, shares);
    }

    function sell(uint256 index, uint256 shares, uint256 proceeds) internal {
        stocks[index].burn(account, shares);
        usdc.mint(account, proceeds);
    }
}
