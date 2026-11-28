// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {Vm, VmSafe} from "forge-std/Vm.sol";

import {IPolicy, IUserOpPolicy} from "namera/policies/interfaces/IPolicy.sol";
import {UserOpCalls} from "namera/policies/lib/UserOpCalls.sol";

import {TradeConfig} from "../../../src/lib/TradeConfig.sol";
import {Agents} from "../../utils/Agents.sol";
import {Base} from "../../utils/Base.sol";
import {TradeCalls} from "../../utils/TradeCalls.sol";
import {TradePolicyTest} from "../../utils/TradePolicyTest.sol";

/// @notice Configuring a session: what the owner may sign, and how each configuration is stored once by its bytes.
contract TradePolicyConfigureTest is TradePolicyTest {
    // What a configuration may hold.

    function test_aConfigurationOfAnotherVersionIsRefused() public {
        TradeConfig.Init memory init = Agents.momentum();
        init.version = 2;

        expectRefused(init, abi.encodeWithSelector(TradeConfig.UnsupportedVersion.selector, uint8(2)));
    }

    function test_anUnknownModeIsRefused() public {
        expectRefused(
            Agents.withMode(Agents.momentum(), 4), abi.encodeWithSelector(TradeConfig.InvalidMode.selector, uint8(4))
        );
    }

    function test_zeroPairsAreRefused() public {
        TradeConfig.Init memory init = Agents.momentum();
        init.settings.maxPairs = 0;

        expectRefused(init, abi.encodeWithSelector(TradeConfig.InvalidMaxPairs.selector, uint8(0)));
    }

    function test_moreThanEightPairsAreRefused() public {
        TradeConfig.Init memory init = Agents.momentum();
        init.settings.maxPairs = 9;

        expectRefused(init, abi.encodeWithSelector(TradeConfig.InvalidMaxPairs.selector, uint8(9)));
    }

    function test_aLimitPast104BitsIsRefused() public {
        TradeConfig.Init memory init = Agents.momentum();
        init.settings.dailyBudget = uint128(1 << 104);

        expectRefused(init, abi.encodeWithSelector(TradeConfig.LimitTooLarge.selector));
    }

    function test_theLargestLimitsAreKept() public {
        TradeConfig.Init memory init = Agents.momentum();
        init.settings.maxUsdcIn = uint128((1 << 104) - 1);
        init.settings.dailyBudget = uint128((1 << 104) - 1);
        configure(SESSION, init);

        assertEq(check(buyNvda(1e30), NOW), VALID_TODAY, "a trillion trillion dollars fits");
    }

    function test_moreThan32StocksAreRefused() public {
        TradeConfig.Init memory init = Agents.momentum();
        init.stocks = new address[](33);
        for (uint256 i; i < init.stocks.length; ++i) {
            init.stocks[i] = address(uint160(0x1000 + i));
        }

        expectRefused(init, abi.encodeWithSelector(TradeConfig.TooManyEntries.selector));
    }

    function test_usdcAsAStockIsRefused() public {
        TradeConfig.Init memory init = Agents.momentum();
        init.stocks[1] = Base.USDC;

        expectRefused(init, abi.encodeWithSelector(TradeConfig.InvalidStock.selector, Base.USDC));
    }

    function test_aStockListedTwiceIsRefused() public {
        TradeConfig.Init memory init = Agents.momentum();
        init.stocks[3] = Base.NVDA;

        expectRefused(init, abi.encodeWithSelector(TradeConfig.InvalidStock.selector, Base.NVDA));
    }

    function test_aPoolListedTwiceInEitherOrderIsRefused() public {
        TradeConfig.Init memory init = Agents.momentum();
        init.pools[4] = TradeConfig.Pool(Base.NVDA, Base.USDC, Base.STOCK_USDC_SPACING);

        expectRefused(
            init,
            abi.encodeWithSelector(TradeConfig.InvalidPool.selector, Base.NVDA, Base.USDC, Base.STOCK_USDC_SPACING)
        );
    }

    function test_aPoolOfOneTokenIsRefused() public {
        TradeConfig.Init memory init = Agents.momentum();
        init.pools[0] = TradeConfig.Pool(Base.NVDA, Base.NVDA, 10);

        expectRefused(init, abi.encodeWithSelector(TradeConfig.InvalidPool.selector, Base.NVDA, Base.NVDA, int24(10)));
    }

    function test_aZeroExVenueWithoutItsSettlerIsRefused() public {
        TradeConfig.Init memory init = Agents.momentum();
        init.venues[2].settler = address(0);

        expectRefused(init, abi.encodeWithSelector(TradeConfig.InvalidVenue.selector, Base.ALLOWANCE_HOLDER));
    }

    function test_aSettlerOnAnotherKindOfVenueIsRefused() public {
        TradeConfig.Init memory init = Agents.momentum();
        init.venues[1].settler = Base.SETTLER;

        expectRefused(init, abi.encodeWithSelector(TradeConfig.InvalidVenue.selector, Base.KYBER_ROUTER));
    }

    function test_aSlipstreamVenueWithoutShapesIsRefused() public {
        expectRefused(
            Agents.slipstreamOnly(Agents.momentum(), 0),
            abi.encodeWithSelector(TradeConfig.InvalidVenue.selector, Base.METADEX_ROUTER)
        );
    }

    function test_anUnknownShapeIsRefused() public {
        expectRefused(
            Agents.slipstreamOnly(Agents.momentum(), 4),
            abi.encodeWithSelector(TradeConfig.InvalidVenue.selector, Base.METADEX_ROUTER)
        );
    }

    function test_shapesOnAnAggregatorAreRefused() public {
        TradeConfig.Init memory init = Agents.momentum();
        init.venues[1].shapes = TradeConfig.SINGLE;

        expectRefused(init, abi.encodeWithSelector(TradeConfig.InvalidVenue.selector, Base.KYBER_ROUTER));
    }

    function test_anUnknownKindOfVenueIsRefused() public {
        TradeConfig.Init memory init = Agents.momentum();
        init.venues[1].kind = 3;

        expectRefused(init, abi.encodeWithSelector(TradeConfig.InvalidVenue.selector, Base.KYBER_ROUTER));
    }

    function test_aVenueListedTwiceIsRefused() public {
        TradeConfig.Init memory init = Agents.momentum();
        init.venues[1] = init.venues[0];

        expectRefused(init, abi.encodeWithSelector(TradeConfig.InvalidVenue.selector, Base.METADEX_ROUTER));
    }

    // Reading what was configured.

    function test_aPoolListedWithItsTokensReversedStillMatches() public {
        TradeConfig.Init memory init = Agents.momentum();
        init.pools[0] = TradeConfig.Pool(Base.NVDA, Base.USDC, Base.STOCK_USDC_SPACING);
        configure(SESSION, init);

        assertEq(check(buyNvda(100e6), NOW), VALID_TODAY);
    }

    function test_theLastPoolOfAnOddCountMatches() public {
        // Five pools: the last sits alone in its word.
        assertEq(check(sellMstrThroughCbBtc(), NOW), VALID);
    }

    function test_aVenueListedAfterAZeroExVenueIsFound() public {
        TradeConfig.Init memory init = Agents.momentum();
        (init.venues[0], init.venues[2]) = (init.venues[2], init.venues[0]);
        configure(SESSION, init);

        assertEq(check(buyNvda(100e6), NOW), VALID_TODAY, "past the Settler's word");
    }

    // Storing configurations.

    function test_configuringASessionEmitsPolicySet() public {
        vm.expectEmit(address(policy));
        emit IPolicy.PolicySet(keccak256("another session"), multiplexer, account);

        configure(keccak256("another session"), Agents.momentum());
    }

    function test_anUnconfiguredSessionReverts() public {
        bytes32 unknown = keccak256("never configured");
        vm.expectRevert(abi.encodeWithSelector(IPolicy.PolicyNotInitialized.selector, unknown, multiplexer, account));

        check(unknown, TradeCalls.execute(buyNvda(100e6), NOW));
    }

    function test_aRenewalWithTheSameConfigurationDeploysNothing() public {
        address first = policy.configOf(SESSION, multiplexer, account);
        bytes32 renewal = keccak256("session: momentum, renewed");

        vm.startStateDiffRecording();
        configure(renewal, Agents.momentum());
        Vm.AccountAccess[] memory accesses = vm.stopAndReturnStateDiff();

        assertEq(policy.configOf(renewal, multiplexer, account), first, "the same data contract");
        for (uint256 i; i < accesses.length; ++i) {
            assertTrue(accesses[i].kind != VmSafe.AccountAccessKind.Create, "no contract created");
        }
    }

    function test_identicalConfigurationsOfTwoAccountsShareOneDataContract() public {
        address other = makeAddr("another account");
        vm.prank(multiplexer);
        policy.initializeWithMultiplexer(other, SESSION, Agents.encode(Agents.momentum()));

        assertEq(policy.configOf(SESSION, multiplexer, other), policy.configOf(SESSION, multiplexer, account));
    }

    function test_aChangedConfigurationGetsItsOwnDataContract() public {
        address before = policy.configOf(SESSION, multiplexer, account);
        configure(SESSION, Agents.withMode(Agents.momentum(), TradeConfig.SELL));

        assertTrue(policy.configOf(SESSION, multiplexer, account) != before);
    }

    function test_itReportsTheUserOperationPolicyKind() public view {
        assertTrue(policy.supportsInterface(type(IUserOpPolicy).interfaceId), "Smart Sessions checks this on enable");
    }

    function expectRefused(TradeConfig.Init memory init, bytes memory reason) internal {
        vm.expectRevert(reason);
        vm.prank(multiplexer);
        policy.initializeWithMultiplexer(account, keccak256("refused"), Agents.encode(init));
    }

    function sellMstrThroughCbBtc() internal view returns (UserOpCalls.Call[] memory) {
        return TradeCalls.pair(
            TradeCalls.approve(Base.MSTR, Base.METADEX_ROUTER, 1e8),
            TradeCalls.exactInput(
                Base.METADEX_ROUTER,
                TradeCalls.path(Base.MSTR, Base.CBBTC_MSTR_SPACING, Base.CBBTC, Base.USDC_CBBTC_SPACING, Base.USDC),
                account,
                1e8,
                1
            )
        );
    }
}
