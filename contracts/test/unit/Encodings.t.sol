// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {Test} from "forge-std/Test.sol";

import {GuardConfig} from "../../src/lib/GuardConfig.sol";
import {Outcome} from "../../src/lib/Outcome.sol";
import {TradeConfig} from "../../src/lib/TradeConfig.sol";
import {CashReserve} from "../../src/rules/CashReserve.sol";
import {FairPrice} from "../../src/rules/FairPrice.sol";
import {Rebalance} from "../../src/rules/Rebalance.sol";
import {SlippageBudget} from "../../src/rules/SlippageBudget.sol";
import {StockCap} from "../../src/rules/StockCap.sol";
import {StopLossFloor} from "../../src/rules/StopLossFloor.sol";
import {TradeSize} from "../../src/rules/TradeSize.sol";
import {Agents} from "../utils/Agents.sol";
import {Base} from "../utils/Base.sol";
import {EncodingsHarness} from "../utils/EncodingsHarness.sol";

/// @notice Writes `test/encodings.json`: agents' configurations as the owner signs them, the bytes the policies pack
/// them into and where they store them, from the contracts' own code. `packages/chain`'s encoders must give the same
/// bytes for the same configurations, so neither side can drift from the other.
contract EncodingsTest is Test {
    address internal constant TRADE_POLICY = address(0x1D9021C28eD76f0F8aA3B4Db35F80aEb4E5C1e1D);
    address internal constant TRADE_GUARD = address(0x8D78FA2e59eF67208033d6Ff1c7C61EFdf62819d);
    /// @dev Base's NVDA, TSLA and AAPL feeds.
    address internal constant NVDA_FEED = 0x04689a41629776563E6822F76f2e57D148d28513;
    address internal constant TSLA_FEED = 0xFaf869185383a24F8cb00e27BdA6b63B9905DCb4;
    address internal constant AAPL_FEED = 0x787f13dEa48Db0897CbCDD985de77809D837F988;

    EncodingsHarness internal harness = new EncodingsHarness();

    function test_writesTheSharedEncodings() public {
        string memory trade = "trade";
        _trade(trade, "momentum", Agents.momentum());
        string memory trades = _trade(trade, "seller", seller());

        string memory guard = "guard";
        _guard(guard, "everyRule", everyRule());
        string memory guards = _guard(guard, "trader", trader());

        string memory root = "encodings";
        vm.serializeString(root, "trade", trades);
        vm.writeJson(vm.serializeString(root, "guard", guards), "test/encodings.json");
    }

    /// @dev A Stop-loss guard's trading: sells of NVDA in its pool, nothing else.
    function seller() internal pure returns (TradeConfig.Init memory init) {
        init.version = TradeConfig.VERSION;
        init.settings = TradeConfig.Settings({mode: TradeConfig.SELL, maxPairs: 1, maxUsdcIn: 100e6, dailyBudget: 0});
        init.agent = keccak256("agent: seller");
        init.stocks = new address[](1);
        init.stocks[0] = Base.NVDA;
        init.pools = new TradeConfig.Pool[](1);
        init.pools[0] = TradeConfig.Pool(Base.USDC, Base.NVDA, Base.STOCK_USDC_SPACING);
        init.venues = new TradeConfig.Venue[](1);
        init.venues[0] = TradeConfig.Venue(TradeConfig.SLIPSTREAM, TradeConfig.SINGLE, Base.METADEX_ROUTER, address(0));
    }

    /// @dev Three markets by ascending token (TSLA, NVDA, AAPL), every rule kind, an aggregator: the portfolio scope.
    function everyRule() internal pure returns (GuardConfig.Init memory init) {
        init.version = GuardConfig.VERSION;
        init.mode = Outcome.REBALANCE;
        init.scope = GuardConfig.PORTFOLIO;
        init.prices = Outcome.Prices({tradeWhilePaused: true, liveAge: 26 hours, pausedAge: 80 hours});
        init.markets = new GuardConfig.Market[](3);
        init.markets[0] = GuardConfig.Market(Base.TSLA, TSLA_FEED, true);
        init.markets[1] = GuardConfig.Market(Base.NVDA, NVDA_FEED, true);
        init.markets[2] = GuardConfig.Market(Base.AAPL, AAPL_FEED, false);
        uint64[] memory floors = new uint64[](3);
        floors[1] = 90e8;
        uint16[] memory targets = new uint16[](3);
        (targets[0], targets[1], targets[2]) = (2500, 2500, 3000);
        init.rules = new GuardConfig.Rule[](7);
        init.rules[0] = GuardConfig.Rule(GuardConfig.TRADE_SIZE, abi.encode(TradeSize.Config(5e6, 400e6)));
        init.rules[1] = GuardConfig.Rule(GuardConfig.FAIR_PRICE, abi.encode(FairPrice.Config(100, 50)));
        init.rules[2] = GuardConfig.Rule(GuardConfig.STOCK_CAP, abi.encode(StockCap.Config(3000)));
        init.rules[3] = GuardConfig.Rule(GuardConfig.CASH_RESERVE, abi.encode(CashReserve.Config(1000)));
        init.rules[4] = GuardConfig.Rule(GuardConfig.STOP_LOSS_FLOOR, abi.encode(StopLossFloor.Config(floors)));
        init.rules[5] =
            GuardConfig.Rule(GuardConfig.REBALANCE, abi.encode(Rebalance.Config(2000, targets, 100, 5, 10, 100)));
        init.rules[6] =
            GuardConfig.Rule(GuardConfig.SLIPPAGE_BUDGET, abi.encode(SlippageBudget.Config(17_500_000, 7 days)));
        init.opaqueSpenders = new address[](1);
        init.opaqueSpenders[0] = Base.KYBER_ROUTER;
        init.agent = keccak256("agent: rebalancer");
    }

    /// @dev Trade rules only, two markets, no aggregator: the traded scope.
    function trader() internal pure returns (GuardConfig.Init memory init) {
        init.version = GuardConfig.VERSION;
        init.mode = Outcome.BOTH;
        init.scope = GuardConfig.TRADED;
        init.prices = Outcome.Prices({tradeWhilePaused: false, liveAge: 26 hours, pausedAge: 80 hours});
        init.markets = new GuardConfig.Market[](2);
        init.markets[0] = GuardConfig.Market(Base.TSLA, TSLA_FEED, false);
        init.markets[1] = GuardConfig.Market(Base.NVDA, NVDA_FEED, true);
        init.rules = new GuardConfig.Rule[](2);
        init.rules[0] = GuardConfig.Rule(GuardConfig.TRADE_SIZE, abi.encode(TradeSize.Config(5e6, 100e6)));
        init.rules[1] = GuardConfig.Rule(GuardConfig.FAIR_PRICE, abi.encode(FairPrice.Config(100, 50)));
        init.agent = keccak256("agent: trader");
    }

    function _trade(string memory group, string memory name, TradeConfig.Init memory init)
        internal
        returns (string memory)
    {
        bytes memory initData = abi.encode(init);
        return
            vm.serializeString(group, name, _case(name, initData, harness.packTrade(initData, Base.USDC), TRADE_POLICY));
    }

    function _guard(string memory group, string memory name, GuardConfig.Init memory init)
        internal
        returns (string memory)
    {
        bytes memory initData = abi.encode(init);
        return
            vm.serializeString(group, name, _case(name, initData, harness.packGuard(initData, Base.USDC), TRADE_GUARD));
    }

    function _case(string memory name, bytes memory initData, bytes memory packed, address policy)
        internal
        returns (string memory)
    {
        string memory key = string.concat("case.", name);
        vm.serializeBytes(key, "initData", initData);
        vm.serializeBytes(key, "packed", packed);
        vm.serializeAddress(key, "policy", policy);
        return vm.serializeAddress(key, "pointer", harness.pointer(packed, policy));
    }
}
