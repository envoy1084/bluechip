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
import {Rules} from "./Rules.sol";
import {TestFeed, TestPriceSource, TestRouter, TestToken} from "./StandIns.sol";
import {TradeCalls} from "./TradeCalls.sol";

/// @notice `TradeGuard` offline, with every kind of thing a catalog lists: three stocks on Chainlink feeds (8
/// decimals, US equity hours; $100, $200 and $50), one 18-decimal asset on a price source ($25), one unpriced asset,
/// three venues (a Slipstream router that really swaps, Kyber and 0x, read only) and a fee of at most 0.5% to
/// `treasury` (`BpsFee`). The test plays Smart Sessions (`SMART_SESSIONS`) for validation and `hook` for execution,
/// and `account` makes the operation's calls.
abstract contract GuardTest is Test {
    /// @dev Monday 2026-11-30 13:20 UTC: the US market's week.
    uint256 internal constant NOW = 1_796_040_000;
    bytes32 internal constant SESSION = keccak256("session");
    /// @dev The id `SessionHook` gives the session's first execution policy: `keccak256(abi.encode(id, 0))`.
    bytes32 internal constant EXECUTION = keccak256(abi.encode(SESSION, uint256(0)));
    bytes32 internal constant AGENT = keccak256("momentum");
    address internal constant SMART_SESSIONS = 0x32651a86C9da0C494f6DE9F0A681c5f083f999f4;
    int24 internal constant SPACING = 10;

    uint8 internal constant STOCK0 = 0;
    uint8 internal constant STOCK1 = 1;
    uint8 internal constant STOCK2 = 2;
    uint8 internal constant SOURCED = 3;
    uint8 internal constant UNPRICED = 4;
    uint8 internal constant SLIPSTREAM = 0;
    uint8 internal constant KYBER = 1;
    uint8 internal constant ZEROX = 2;
    uint16 internal constant FEE_BPS = 50;

    Catalogs internal catalogs;
    TradeGuard internal guard;
    AgentConfigs internal configs;
    Pricing internal pricing;
    StandardRules internal rules;
    SlipstreamVenue internal slipstream;
    KyberVenue internal kyber;
    ZeroExVenue internal zeroEx;
    BpsFee internal fees;

    TestToken internal usdc;
    TestToken[3] internal stocks;
    TestFeed[3] internal feeds;
    TestToken internal sourced;
    TestToken internal unpriced;
    TestPriceSource internal source;
    TestFeed internal sequencer;
    TestRouter internal router;

    address internal kyberRouter = makeAddr("kyberRouter");
    address internal allowanceHolder = makeAddr("allowanceHolder");
    address internal settler = makeAddr("settler");
    address internal account = makeAddr("account");
    address internal hook = makeAddr("hook");
    address internal treasury = makeAddr("treasury");
    address internal catalog;

    function setUp() public virtual {
        vm.warp(NOW);
        catalogs = new Catalogs();
        configs = new AgentConfigs(catalogs);
        pricing = new Pricing();
        guard = new TradeGuard(configs, pricing, hook);
        rules = new StandardRules();
        slipstream = new SlipstreamVenue();
        kyber = new KyberVenue();
        zeroEx = new ZeroExVenue();
        fees = new BpsFee();
        router = new TestRouter();

        usdc = new TestToken("USDC", 6);
        int256[3] memory answers = [int256(100e8), int256(200e8), int256(50e8)];
        for (uint256 i; i < 3; ++i) {
            stocks[i] = new TestToken(string.concat("STOCK", vm.toString(i)), 8);
            feeds[i] = new TestFeed();
            feeds[i].set(answers[i], NOW, NOW);
        }
        sourced = new TestToken("SOURCED", 18);
        unpriced = new TestToken("UNPRICED", 8);
        source = new TestPriceSource();
        source.set(address(sourced), 25e18, NOW, true);
        sequencer = new TestFeed();
        sequencer.set(0, NOW - 2 hours, NOW - 2 hours);

        catalog = catalogs.publish(abi.encode(catalogInit()));
        usdc.mint(account, 10_000e6);
    }

    function catalogInit() internal view returns (Catalog.Init memory init) {
        init.version = Catalog.VERSION;
        init.cash = address(usdc);
        init.sequencerFeed = address(sequencer);
        init.sequencerGrace = 1 hours;
        init.assets = new Catalog.Asset[](5);
        for (uint256 i; i < 3; ++i) {
            init.assets[i] = Catalog.Asset(
                address(stocks[i]), Catalog.Price(Catalog.CHAINLINK, Catalog.US_EQUITY, address(feeds[i])), 0
            );
        }
        init.assets[SOURCED] =
            Catalog.Asset(address(sourced), Catalog.Price(Catalog.SOURCE, Catalog.ALWAYS, address(source)), 0);
        init.assets[UNPRICED] =
            Catalog.Asset(address(unpriced), Catalog.Price(Catalog.UNPRICED, Catalog.ALWAYS, address(0)), 0);
        init.venues = new Catalog.Venue[](3);
        init.venues[SLIPSTREAM] = Catalog.Venue(address(slipstream), address(router), pools());
        init.venues[KYBER] = Catalog.Venue(address(kyber), kyberRouter, "");
        init.venues[ZEROX] = Catalog.Venue(address(zeroEx), allowanceHolder, abi.encodePacked(settler));
        init.fee = Catalog.Fee(address(fees), abi.encode(treasury, FEE_BPS));
    }

    /// @dev Single pools and paths, each asset against USDC, and stock 0 against stock 1.
    function pools() internal view returns (bytes memory settings) {
        settings = abi.encodePacked(uint8(3));
        address[5] memory tokens =
            [address(stocks[0]), address(stocks[1]), address(stocks[2]), address(sourced), address(unpriced)];
        for (uint256 i; i < 5; ++i) {
            settings = abi.encodePacked(settings, SlipstreamCalls.poolKey(address(usdc), tokens[i], SPACING));
        }
        settings = abi.encodePacked(settings, SlipstreamCalls.poolKey(address(stocks[0]), address(stocks[1]), SPACING));
    }

    /// @notice A trader: stocks 0 and 1 to trade, stock 2 held only; Slipstream; both ways; trade rules (a $5 to
    /// $1,000 trade, a 1% collar, 0.5% paused) and $1,000 of slippage a week, which bounds its sales; $1,000 per
    /// operation, $5,000 a day.
    function trader() internal view returns (AgentConfig.Init memory init) {
        init.version = AgentConfig.VERSION;
        init.catalog = catalog;
        init.hook = hook;
        init.agent = AGENT;
        init.mode = AgentConfig.BOTH;
        init.scope = AgentConfig.TRADED;
        init.prices = AgentConfig.Prices(true, 26 hours, 80 hours);
        init.maxLegs = 4;
        init.assets = new uint16[](3);
        (init.assets[0], init.assets[1], init.assets[2]) = (STOCK0, STOCK1, STOCK2);
        init.tradable = 0x3;
        init.venues = new uint8[](1);
        init.venues[0] = SLIPSTREAM;
        init.maxCashIn = 1000e6;
        init.dailyCash = 5000e6;
        init.ruleSets = new AgentConfig.RuleSet[](1);
        init.ruleSets[0] = AgentConfig.RuleSet(
            address(rules),
            abi.encodePacked(
                Rules.tradeSize(5e18, 1000e18), Rules.fairPrice(100, 50), Rules.slippageBudget(1000e18, 7 days)
            )
        );
    }

    /// @notice `init` with stock 2 swapped for the unpriced asset, tradable, and unit limits (1e20 of each per operation
    /// and per day), which bound its sales where no price can.
    function withUnpriced(AgentConfig.Init memory init) internal pure returns (AgentConfig.Init memory) {
        init.assets[2] = UNPRICED;
        init.tradable = 0x7;
        uint128[] memory limits = new uint128[](3);
        (limits[0], limits[1], limits[2]) = (1e20, 1e20, 1e20);
        init.ruleSets[0].rules = abi.encodePacked(init.ruleSets[0].rules, Rules.unitLimits(limits, limits));
        return init;
    }

    /// @notice Installs `init` in both slots, as Smart Sessions and `SessionHook` do.
    function configure(AgentConfig.Init memory init) internal {
        vm.prank(SMART_SESSIONS);
        guard.initializeWithMultiplexer(account, SESSION, abi.encode(init));
        vm.prank(hook);
        guard.initializeWithMultiplexer(account, EXECUTION, abi.encode(init));
    }

    /// @notice Validation of an operation making `calls` and stating the time, on lane 0.
    function validate(UserOpCalls.Call[] memory calls) internal returns (uint256) {
        return validate(TradeCalls.execute(calls, block.timestamp));
    }

    function validate(bytes memory callData) internal returns (uint256) {
        return validate(callData, 0);
    }

    /// @notice Validation of an operation making `callData` with `nonce` (Kernel's key, then the sequence).
    function validate(bytes memory callData, uint256 nonce) internal returns (uint256) {
        ERC4337.PackedUserOperation memory op;
        op.sender = account;
        op.nonce = nonce;
        op.callData = callData;
        vm.prank(SMART_SESSIONS);
        return guard.checkUserOpPolicy(SESSION, op);
    }

    /// @notice The guard's `preCheck` and then the operation's calls, made by the account; `post` finishes it.
    function pre(UserOpCalls.Call[] memory calls) internal returns (bytes memory context) {
        vm.prank(hook);
        context = guard.preCheck(EXECUTION, account, TradeCalls.execute(calls, block.timestamp));
        for (uint256 i; i < calls.length; ++i) {
            vm.prank(account);
            (bool ok, bytes memory result) = calls[i].target.call{value: calls[i].value}(calls[i].data);
            if (!ok) {
                assembly ("memory-safe") {
                    revert(add(result, 0x20), mload(result))
                }
            }
        }
    }

    function post(bytes memory context) internal {
        vm.prank(hook);
        guard.postCheck(EXECUTION, account, context);
    }

    /// @notice A whole operation: `pre`, then `post`.
    function run(UserOpCalls.Call[] memory calls) internal {
        post(pre(calls));
    }

    /// @notice Buying `amountOut` of `token` for `cost` USDC through the Slipstream router, at that rate.
    function buy(address token, uint256 cost, uint256 amountOut) internal returns (UserOpCalls.Call[] memory) {
        router.setRate(address(usdc), token, amountOut, cost);
        return TradeCalls.pair(
            TradeCalls.approve(address(usdc), address(router), cost),
            TradeCalls.exactInputSingle(address(router), address(usdc), token, SPACING, account, cost, 1)
        );
    }

    /// @notice `calls`, then paying `amount` of fee to `to`: a cash transfer, as the guard reads a fee call.
    function withFee(UserOpCalls.Call[] memory calls, address to, uint256 amount)
        internal
        view
        returns (UserOpCalls.Call[] memory withCall)
    {
        withCall = new UserOpCalls.Call[](calls.length + 1);
        for (uint256 i; i < calls.length; ++i) {
            withCall[i] = calls[i];
        }
        withCall[calls.length] = UserOpCalls.Call(address(usdc), 0, abi.encodeCall(usdc.transfer, (to, amount)));
    }

    function withFee(UserOpCalls.Call[] memory calls, uint256 amount)
        internal
        view
        returns (UserOpCalls.Call[] memory)
    {
        return withFee(calls, treasury, amount);
    }

    /// @notice Selling `amount` of `token` for `proceeds` USDC through the Slipstream router, at that rate.
    function sell(address token, uint256 amount, uint256 proceeds) internal returns (UserOpCalls.Call[] memory) {
        router.setRate(token, address(usdc), proceeds, amount);
        return TradeCalls.pair(
            TradeCalls.approve(token, address(router), amount),
            TradeCalls.exactInputSingle(address(router), token, address(usdc), SPACING, account, amount, 1)
        );
    }
}
