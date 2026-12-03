// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {Test} from "forge-std/Test.sol";
import {ERC4337} from "solady/accounts/ERC4337.sol";

import {UserOpCalls} from "namera/policies/lib/UserOpCalls.sol";

import {AgentConfigs} from "../../src/core/AgentConfigs.sol";
import {Catalogs} from "../../src/core/Catalogs.sol";
import {Pricing} from "../../src/core/Pricing.sol";
import {TradeGuard} from "../../src/core/TradeGuard.sol";
import {AgentConfig} from "../../src/core/libraries/AgentConfig.sol";
import {Catalog} from "../../src/core/libraries/Catalog.sol";
import {BpsFee} from "../../src/fees/BpsFee.sol";
import {StandardRules} from "../../src/rules/StandardRules.sol";
import {KyberVenue} from "../../src/venues/KyberVenue.sol";
import {SlipstreamVenue} from "../../src/venues/SlipstreamVenue.sol";
import {ZeroExVenue} from "../../src/venues/ZeroExVenue.sol";
import {SlipstreamCalls} from "../../src/venues/calls/SlipstreamCalls.sol";
import {Agents} from "../utils/Agents.sol";
import {Base} from "../utils/Base.sol";
import {GuardRunner} from "../utils/GuardRunner.sol";
import {Rules} from "../utils/Rules.sol";
import {TestFeed, TestRouter, TestToken} from "../utils/StandIns.sol";
import {TradeCalls} from "../utils/TradeCalls.sol";

/// @notice `TradeGuard`'s gas around a $100 buy of stock 0 for each kind of agent, measured as the baseline before the
/// v1 rewrite was (`research/gas-baseline/TradeGuardGasTest.json`): `preCheck` and `postCheck` from cold storage as an
/// operation pays them (`--isolate`), after a first trade warmed each agent's ledgers. Four stocks at $100, three
/// tradable; the account holds $1,000, 2 shares of stock 0 and 1 of stock 1. The catalog's fee is at most 0.5%, which a
/// trader's buy pays in `traderBuyWithFee`. Recorded in `snapshots/TradeGuardGasTest.json`.
contract TradeGuardGasTest is Test {
    /// @dev Monday 2026-11-30 13:20 UTC.
    uint256 internal constant NOW = 1_796_040_000;
    bytes32 internal constant SESSION = keccak256("session");

    Catalogs internal catalogs = new Catalogs();
    TradeGuard internal guard = new TradeGuard(new AgentConfigs(catalogs), new Pricing(), makeAddr("account"));
    StandardRules internal rules = new StandardRules();
    TestRouter internal swapRouter = new TestRouter();
    TestToken internal usdc = new TestToken("USDC", 6);
    TestToken[] internal stocks;
    GuardRunner internal runner;
    address internal catalog;

    /// @dev How many stocks the catalog lists and the stock picker values.
    function stockCount() internal pure virtual returns (uint256) {
        return 4;
    }

    function setUp() public {
        vm.warp(NOW);
        runner = GuardRunner(makeAddr("account"));
        deployCodeTo("GuardRunner.sol:GuardRunner", address(runner));

        Catalog.Init memory init;
        init.version = Catalog.VERSION;
        init.cash = address(usdc);
        TestFeed sequencer = new TestFeed();
        sequencer.set(0, NOW - 2 hours, NOW - 2 hours);
        init.sequencerFeed = address(sequencer);
        init.sequencerGrace = 1 hours;
        init.assets = new Catalog.Asset[](stockCount());
        bytes memory pools = abi.encodePacked(uint8(3));
        for (uint256 i; i < stockCount(); ++i) {
            stocks.push(new TestToken(string.concat("STOCK", vm.toString(i)), 8));
            TestFeed feed = new TestFeed();
            feed.set(100e8, NOW - 60, NOW - 60);
            init.assets[i] = Catalog.Asset(
                address(stocks[i]), Catalog.Price(Catalog.CHAINLINK, Catalog.US_EQUITY, address(feed)), 0
            );
            pools = abi.encodePacked(pools, SlipstreamCalls.poolKey(address(usdc), address(stocks[i]), 10));
        }
        init.venues = new Catalog.Venue[](2);
        init.venues[0] = Catalog.Venue(address(new SlipstreamVenue()), address(swapRouter), pools);
        init.venues[1] = Catalog.Venue(address(new KyberVenue()), makeAddr("kyber router"), "");
        init.fee = Catalog.Fee(address(new BpsFee()), abi.encode(makeAddr("treasury"), uint16(50)));
        catalog = catalogs.publish(abi.encode(init));

        usdc.mint(address(runner), 1000e6);
        stocks[0].mint(address(runner), 2e8);
        stocks[1].mint(address(runner), 1e8);
        // Beyond the baseline's four, every stock is held: the portfolio scope prices each.
        for (uint256 i = 4; i < stockCount(); ++i) {
            stocks[i].mint(address(runner), 1e8);
        }
        swapRouter.setRate(address(usdc), address(stocks[0]), 1e8, 100e6);
    }

    function test_aTradersBuy() public virtual {
        measureBuy("traderBuy", trader());
    }

    /// @dev The same buy, ending with its fee at the catalog's maximum: the transfer itself and the schedule's call.
    function test_aTradersBuyWithItsFee() public virtual {
        runner.configure(guard, SESSION, abi.encode(trader()));
        swapRouter.setRate(address(usdc), address(stocks[0]), 0.099e8, 10e6);
        runner.run(guard, SESSION, withFee(buyStock0(10e6), 0.05e6));
        swapRouter.setRate(address(usdc), address(stocks[0]), 1e8, 100e6);

        GuardRunner.Gas memory gas = runner.run(guard, SESSION, withFee(buyStock0(100e6), 0.5e6));

        vm.snapshotValue("traderBuyWithFee", gas.pre + gas.post);
    }

    function test_aStockPickersBuy() public virtual {
        measureBuy("stockPickerBuy", stockPicker());
    }

    function test_enablingAStockPicker() public virtual {
        vm.snapshotValue("enableStockPicker", runner.configure(guard, SESSION, abi.encode(stockPicker())));
    }

    /// @dev Both of a session's slots, as enabling a session installs them: the second finds the configuration stored.
    function test_enablingAStockPickerInBothSlots() public virtual {
        bytes memory init = abi.encode(stockPicker());
        uint256 validation = runner.configure(guard, SESSION, init);
        uint256 execution = runner.configure(guard, keccak256("execution slot"), init);
        vm.snapshotValue("enableStockPickerBothSlots", validation + execution);
    }

    /// @notice A trader with trade rules only, in the traded scope: trades of $5 to $1,000, a 1% collar (0.5% paused),
    /// $40 of slippage a week; allowed an aggregator.
    function trader() internal view returns (AgentConfig.Init memory init) {
        init.version = AgentConfig.VERSION;
        init.catalog = catalog;
        init.hook = address(runner);
        init.agent = keccak256("agent");
        init.mode = AgentConfig.BOTH;
        init.scope = AgentConfig.TRADED;
        init.prices = AgentConfig.Prices({tradeWhilePaused: false, liveAge: 26 hours, pausedAge: 80 hours});
        init.maxLegs = 4;
        init.assets = new uint16[](stockCount());
        for (uint256 i; i < stockCount(); ++i) {
            init.assets[i] = uint8(i);
        }
        init.tradable = 0x7;
        init.venues = new uint8[](2);
        (init.venues[0], init.venues[1]) = (0, 1);
        init.maxCashIn = 1000e6;
        init.dailyCash = 5000e6;
        init.ruleSets = new AgentConfig.RuleSet[](1);
        init.ruleSets[0] = AgentConfig.RuleSet(
            address(rules),
            abi.encodePacked(
                Rules.tradeSize(5e18, 1000e18), Rules.fairPrice(100, 50), Rules.slippageBudget(40e18, 7 days)
            )
        );
    }

    /// @notice A stock picker in the portfolio scope: the trade rules, at most 30% in one stock, 10% kept in cash.
    function stockPicker() internal view returns (AgentConfig.Init memory init) {
        init = trader();
        init.scope = AgentConfig.PORTFOLIO;
        init.ruleSets[0].rules = abi.encodePacked(
            Rules.tradeSize(5e18, 1000e18),
            Rules.fairPrice(100, 50),
            Rules.stockCap(3000),
            Rules.cashReserve(1000),
            Rules.slippageBudget(40e18, 7 days)
        );
    }

    function measureBuy(string memory name, AgentConfig.Init memory init) internal {
        runner.configure(guard, SESSION, abi.encode(init));
        // A first trade at a small loss writes the agent's ledgers, as an agent that has traded has them.
        swapRouter.setRate(address(usdc), address(stocks[0]), 0.099e8, 10e6);
        runner.run(guard, SESSION, buyStock0(10e6));
        swapRouter.setRate(address(usdc), address(stocks[0]), 1e8, 100e6);

        GuardRunner.Gas memory gas = runner.run(guard, SESSION, buyStock0(100e6));

        vm.snapshotValue(name, gas.pre + gas.post);
    }

    function withFee(UserOpCalls.Call[] memory trade, uint256 fee) internal returns (UserOpCalls.Call[] memory calls) {
        calls = new UserOpCalls.Call[](3);
        (calls[0], calls[1]) = (trade[0], trade[1]);
        calls[2] = UserOpCalls.Call(address(usdc), 0, abi.encodeCall(usdc.transfer, (makeAddr("treasury"), fee)));
    }

    function buyStock0(uint256 cost) internal view returns (UserOpCalls.Call[] memory) {
        return TradeCalls.pair(
            TradeCalls.approve(address(usdc), address(swapRouter), cost),
            TradeCalls.exactInputSingle(
                address(swapRouter), address(usdc), address(stocks[0]), 10, address(runner), cost, 1
            )
        );
    }
}

/// @notice The same stock picker valuing 13 stocks, each held, as Base lists them: what the portfolio scope costs per
/// asset. Recorded in `snapshots/PortfolioGasTest.json`.
contract PortfolioGasTest is TradeGuardGasTest {
    function stockCount() internal pure override returns (uint256) {
        return 13;
    }

    function test_aTradersBuy() public override {}

    function test_aTradersBuyWithItsFee() public override {}

    function test_enablingAStockPicker() public override {}

    function test_enablingAStockPickerInBothSlots() public override {}
}

/// @notice `TradeGuard`'s validation gas per shape for Momentum (`Agents.momentum`), from cold storage as in an
/// operation (each test is its own transaction: `--isolate`), as the baseline before the v1 rewrite measured
/// `TradePolicy` (`research/gas-baseline/TradePolicyGasTest.json`). Recorded in `snapshots/ValidationGasTest.json`.
contract ValidationGasTest is Test {
    /// @dev Monday 2026-11-30 13:20 UTC.
    uint256 internal constant NOW = 1_796_040_000;
    bytes32 internal constant SESSION = keccak256("session");
    bytes32 internal constant EXECUTION = keccak256(abi.encode(SESSION, uint256(0)));
    address internal constant SMART_SESSIONS = 0x32651a86C9da0C494f6DE9F0A681c5f083f999f4;

    Catalogs internal catalogs = new Catalogs();
    TradeGuard internal guard = new TradeGuard(new AgentConfigs(catalogs), new Pricing(), makeAddr("hook"));
    address internal account = makeAddr("account");
    address internal constant TREASURY = address(0x7ea5);

    function setUp() public {
        vm.warp(NOW);
        vm.etch(Base.USDC, address(new TestToken("USDC", 6)).code);
        address[4] memory stocks = [Base.NVDA, Base.MSTR, Base.AAPL, Base.TSLA];
        address[4] memory feeds;
        for (uint256 i; i < 4; ++i) {
            vm.etch(stocks[i], address(new TestToken("STOCK", 8)).code);
            feeds[i] = address(new TestFeed());
        }
        Agents.Adapters memory adapters =
            Agents.Adapters(address(new SlipstreamVenue()), address(new KyberVenue()), address(new ZeroExVenue()));
        Catalog.Init memory init = Agents.catalog(adapters, address(0), feeds);
        init.fee = Catalog.Fee(address(new BpsFee()), abi.encode(TREASURY, uint16(50)));
        address catalog = catalogs.publish(abi.encode(init));
        address hook = makeAddr("hook");
        bytes memory momentum = abi.encode(Agents.momentum(catalog, address(new StandardRules()), hook));
        vm.prank(SMART_SESSIONS);
        guard.initializeWithMultiplexer(account, SESSION, momentum);
        // The execution slot arms the agent, as enabling the session does.
        vm.prank(hook);
        guard.initializeWithMultiplexer(account, EXECUTION, momentum);
    }

    function test_aSinglePoolBuy() public {
        measure("singlePoolBuy", buyNvda(400e6));
    }

    function test_aSinglePoolBuyWithItsFee() public {
        UserOpCalls.Call[] memory buy = buyNvda(400e6);
        UserOpCalls.Call[] memory calls = new UserOpCalls.Call[](3);
        (calls[0], calls[1]) = (buy[0], buy[1]);
        calls[2] = UserOpCalls.Call(Base.USDC, 0, abi.encodeWithSignature("transfer(address,uint256)", TREASURY, 2e6));
        measure("singlePoolBuyWithFee", calls);
    }

    function test_aBuyThroughCbBtc() public {
        measure(
            "pathBuy",
            TradeCalls.pair(
                TradeCalls.approve(Base.USDC, Base.METADEX_ROUTER, 450e6),
                TradeCalls.exactInput(
                    Base.METADEX_ROUTER,
                    TradeCalls.path(Base.USDC, Base.USDC_CBBTC_SPACING, Base.CBBTC, Base.CBBTC_MSTR_SPACING, Base.MSTR),
                    account,
                    450e6,
                    1
                )
            )
        );
    }

    function test_aKyberBuy() public {
        measure(
            "kyberBuy",
            TradeCalls.pair(
                TradeCalls.approve(Base.USDC, Base.KYBER_ROUTER, 500e6),
                TradeCalls.kyberSwap(
                    Base.KYBER_ROUTER, TradeCalls.kyberDescription(Base.USDC, Base.AAPL, account, 500e6, 1)
                )
            )
        );
    }

    function test_aZeroExSell() public {
        measure(
            "zeroExSell",
            TradeCalls.pair(
                TradeCalls.approve(Base.TSLA, Base.ALLOWANCE_HOLDER, 0.752e8),
                TradeCalls.zeroExExec(
                    Base.ALLOWANCE_HOLDER, Base.SETTLER, Base.TSLA, 0.752e8, account, Base.USDC, 297e6
                )
            )
        );
    }

    function test_aSplitBuy() public {
        UserOpCalls.Call[] memory single = buyNvda(300e6);
        measure(
            "splitBuy",
            TradeCalls.pairs(
                single[0],
                single[1],
                TradeCalls.approve(Base.USDC, Base.KYBER_ROUTER, 180e6),
                TradeCalls.kyberSwap(
                    Base.KYBER_ROUTER, TradeCalls.kyberDescription(Base.USDC, Base.NVDA, account, 180e6, 1)
                )
            )
        );
    }

    function test_aSwitchOfThreeHops() public {
        measure(
            "switchThreeHops",
            TradeCalls.pair(
                TradeCalls.approve(Base.AAPL, Base.METADEX_ROUTER, 1e8),
                TradeCalls.exactInput(
                    Base.METADEX_ROUTER,
                    TradeCalls.path(
                        Base.AAPL,
                        Base.STOCK_USDC_SPACING,
                        Base.USDC,
                        Base.USDC_CBBTC_SPACING,
                        Base.CBBTC,
                        Base.CBBTC_MSTR_SPACING,
                        Base.MSTR
                    ),
                    account,
                    1e8,
                    1
                )
            )
        );
    }

    function measure(string memory name, UserOpCalls.Call[] memory calls) internal {
        ERC4337.PackedUserOperation memory op;
        op.sender = account;
        op.callData = TradeCalls.execute(calls, NOW);
        vm.prank(SMART_SESSIONS);
        vm.startSnapshotGas(name);
        uint256 validation = guard.checkUserOpPolicy(SESSION, op);
        vm.stopSnapshotGas();
        assertEq(validation, 0, "measured on a passing operation");
    }

    function buyNvda(uint256 usdc) internal view returns (UserOpCalls.Call[] memory) {
        return TradeCalls.pair(
            TradeCalls.approve(Base.USDC, Base.METADEX_ROUTER, usdc),
            TradeCalls.exactInputSingle(
                Base.METADEX_ROUTER, Base.USDC, Base.NVDA, Base.STOCK_USDC_SPACING, account, usdc, 1
            )
        );
    }
}
