// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {LibERC7579} from "solady/accounts/LibERC7579.sol";

import {VALIDATION_FAILED, VALIDATION_SUCCESS} from "namera/policies/lib/PolicyBase.sol";
import {UserOpCalls} from "namera/policies/lib/UserOpCalls.sol";

import {TradeGuard} from "../../../../src/core/TradeGuard.sol";
import {AgentConfig} from "../../../../src/core/libraries/AgentConfig.sol";
import {Catalog} from "../../../../src/core/libraries/Catalog.sol";
import {GuardTest} from "../../../utils/GuardTest.sol";
import {TestFeeSchedule} from "../../../utils/StandIns.sol";
import {TradeCalls} from "../../../utils/TradeCalls.sol";

/// @notice bluechip's fee on an agent's operation: one cash transfer to the catalog's fee recipient, the operation's
/// last call, after a leg. Within the schedule's maximum (here 0.5% of what was traded) and `MAX_FEE_BPS` whatever the
/// schedule says; the rules judge the trade without it, while the cash limits charge it.
contract FeesTest is GuardTest {
    function setUp() public override {
        super.setUp();
        configure(trader());
    }

    // Validation: where a fee call may be.

    function test_aBuyEndingWithItsFeePasses() public {
        assertEq(validate(withFee(buy(address(stocks[0]), 100e6, 1e8), 0.5e6)), VALIDATION_SUCCESS);
    }

    function test_aFeeToAnotherAddressFails() public {
        UserOpCalls.Call[] memory calls = withFee(buy(address(stocks[0]), 100e6, 1e8), makeAddr("someone"), 0.5e6);
        assertEq(validate(calls), VALIDATION_FAILED);
    }

    function test_twoFeeCallsFail() public {
        UserOpCalls.Call[] memory calls = withFee(withFee(buy(address(stocks[0]), 100e6, 1e8), 0.25e6), 0.25e6);
        assertEq(validate(calls), VALIDATION_FAILED);
    }

    function test_aFeeBeforeTheTradeFails() public {
        UserOpCalls.Call[] memory trade = buy(address(stocks[0]), 100e6, 1e8);
        UserOpCalls.Call memory fee = withFee(new UserOpCalls.Call[](0), 0.5e6)[0];
        assertEq(validate(_three(fee, trade[0], trade[1])), VALIDATION_FAILED);
    }

    function test_aFeeWithNoLegFails() public {
        assertEq(validate(withFee(new UserOpCalls.Call[](0), 0.5e6)), VALIDATION_FAILED);
    }

    function test_aFeeWhenTheCatalogListsNoScheduleFails() public {
        Catalog.Init memory init = catalogInit();
        init.fee = Catalog.Fee(address(0), "");
        AgentConfig.Init memory agent = trader();
        agent.catalog = catalogs.publish(abi.encode(init));
        configure(agent);

        assertEq(validate(withFee(buy(address(stocks[0]), 100e6, 1e8), 0.5e6)), VALIDATION_FAILED);
    }

    function test_aFeeSendingValueFails() public {
        UserOpCalls.Call[] memory calls = withFee(buy(address(stocks[0]), 100e6, 1e8), 0.5e6);
        calls[2].value = 1;
        assertEq(validate(calls), VALIDATION_FAILED);
    }

    /// @dev ERC-7579's `try` exec type carries on past a failing call: the guard would add back a fee never paid.
    function test_aFeeInABatchThatSkipsFailingCallsFails() public {
        UserOpCalls.Call[] memory calls = withFee(buy(address(stocks[0]), 100e6, 1e8), 0.5e6);
        bytes32 mode = LibERC7579.encodeMode(LibERC7579.CALLTYPE_BATCH, LibERC7579.EXECTYPE_TRY, bytes4(0), bytes22(0));
        bytes memory callData =
            abi.encodePacked(abi.encodeWithSelector(TradeCalls.EXECUTE, mode, abi.encode(calls)), block.timestamp);
        assertEq(validate(callData), VALIDATION_FAILED);
    }

    function test_aFeeCountsTowardTheMostPerOperation() public {
        assertEq(validate(withFee(buy(address(stocks[0]), 1000e6, 10e8), 1)), VALIDATION_FAILED, "over by the fee");
        assertEq(validate(withFee(buy(address(stocks[0]), 995e6, 9.95e8), 5e6)), VALIDATION_SUCCESS, "exactly");
    }

    function test_aFeeCountsTowardWhatsLeftOfTheDay() public {
        configure(withDailyCash(trader(), 100e6));
        assertEq(validate(withFee(buy(address(stocks[0]), 100e6, 1e8), 0.5e6)), VALIDATION_FAILED);
    }

    // Execution: how much, and who pays.

    function test_aBuysFeeAtTheMaximumIsPaidAndChargedToTheDay() public {
        run(withFee(buy(address(stocks[0]), 100e6, 1e8), 0.5e6));

        assertEq(usdc.balanceOf(treasury), 0.5e6, "the fee paid");
        assertEq(guard.spent(AGENT, hook, account, NOW), 100.5e6, "the day charged the buy and its fee");
    }

    function test_aBuysFeeOneUnitOverTheMaximumIsRefused() public {
        bytes memory context = pre(withFee(buy(address(stocks[0]), 100e6, 1e8), 0.5e6 + 1));
        vm.expectRevert(TradeGuard.OverFee.selector);
        post(context);
    }

    function test_aSalesFeeComesOffItsProceeds() public {
        stocks[0].mint(account, 1e8);
        run(withFee(sell(address(stocks[0]), 1e8, 100e6), 0.5e6));

        assertEq(usdc.balanceOf(account), 10_000e6 + 99.5e6, "the proceeds less the fee");
        assertEq(guard.spent(AGENT, hook, account, NOW), 0.5e6, "the day charged the fee, whatever the proceeds");
    }

    function test_aSalesFeeOneUnitOverTheMaximumIsRefused() public {
        stocks[0].mint(account, 1e8);
        bytes memory context = pre(withFee(sell(address(stocks[0]), 1e8, 100e6), 0.5e6 + 1));
        vm.expectRevert(TradeGuard.OverFee.selector);
        post(context);
    }

    /// @dev A round trip leaves every asset as it was, so there's no trade for a fee to be on.
    function test_aFeeOnARoundTripThatMovesNoAssetIsRefused() public {
        stocks[0].mint(account, 1e8);
        UserOpCalls.Call[] memory buying = buy(address(stocks[0]), 100e6, 1e8);
        UserOpCalls.Call[] memory selling = sell(address(stocks[0]), 1e8, 101e6);
        UserOpCalls.Call[] memory calls = new UserOpCalls.Call[](4);
        (calls[0], calls[1], calls[2], calls[3]) = (buying[0], buying[1], selling[0], selling[1]);

        bytes memory context = pre(withFee(calls, 0.5e6));
        vm.expectRevert(TradeGuard.CashWithoutAsset.selector);
        post(context);
    }

    function test_aSwitchPaysOnlyItsFeeInCash() public {
        stocks[0].mint(account, 1e8);
        run(withFee(switchCall(address(stocks[0]), address(stocks[1]), 1e8, 0.5e8), 0.5e6));

        assertEq(usdc.balanceOf(treasury), 0.5e6, "the fee paid from cash");
        assertEq(guard.spent(AGENT, hook, account, NOW), 0.5e6, "the day charged the fee");
    }

    function test_aSwitchsFeeOneUnitOverTheMaximumIsRefused() public {
        stocks[0].mint(account, 1e8);
        bytes memory context = pre(withFee(switchCall(address(stocks[0]), address(stocks[1]), 1e8, 0.5e8), 0.5e6 + 1));
        vm.expectRevert(TradeGuard.OverFee.selector);
        post(context);
    }

    function test_anUnpricedBuysFeeIsMeasuredOnTheCashItSpent() public {
        configure(withUnpriced(trader()));
        run(withFee(buy(address(unpriced), 100e6, 1e8), 0.5e6));

        bytes memory context = pre(withFee(buy(address(unpriced), 100e6, 1e8), 0.5e6 + 1));
        vm.expectRevert(TradeGuard.OverFee.selector);
        post(context);
    }

    function test_aHostileScheduleIsHeldToTheCeiling() public {
        Catalog.Init memory init = catalogInit();
        init.fee = Catalog.Fee(address(new TestFeeSchedule(treasury, type(uint256).max)), "");
        AgentConfig.Init memory agent = trader();
        agent.catalog = catalogs.publish(abi.encode(init));
        configure(agent);

        run(withFee(buy(address(stocks[0]), 100e6, 1e8), 1e6));
        assertEq(usdc.balanceOf(treasury), 1e6, "1% passes");

        bytes memory context = pre(withFee(buy(address(stocks[0]), 100e6, 1e8), 1e6 + 1));
        vm.expectRevert(TradeGuard.OverFee.selector);
        post(context);
    }

    function test_theRulesAreNotChargedForTheFee() public {
        // $101 for a $100 share: exactly the 1% collar, then 0.5% of fee on top.
        run(withFee(buy(address(stocks[0]), 101e6, 1e8), 0.505e6));
        assertEq(stocks[0].balanceOf(account), 1e8);
    }

    function test_theDayIsChargedForTheFee() public {
        configure(withDailyCash(trader(), 100e6));
        bytes memory context = pre(withFee(buy(address(stocks[0]), 100e6, 1e8), 0.5e6));
        vm.expectRevert(TradeGuard.OverDailyCash.selector);
        post(context);
    }

    function test_theMostPerOperationIsChargedForTheFee() public {
        bytes memory context = pre(withFee(buy(address(stocks[0]), 1000e6, 10e8), 1e6));
        vm.expectRevert(TradeGuard.OverMaxCash.selector);
        post(context);
    }

    function test_aFeeWithNothingMovedIsRefused() public {
        UserOpCalls.Call[] memory calls = new UserOpCalls.Call[](1);
        calls[0] = TradeCalls.approve(address(usdc), address(router), 0);

        bytes memory context = pre(withFee(calls, 0.5e6));
        vm.expectRevert(TradeGuard.CashWithoutAsset.selector);
        post(context);
    }

    // Helpers.

    function withDailyCash(AgentConfig.Init memory init, uint128 dailyCash)
        internal
        pure
        returns (AgentConfig.Init memory)
    {
        init.dailyCash = dailyCash;
        return init;
    }

    function switchCall(address from, address to, uint256 amount, uint256 amountOut)
        internal
        returns (UserOpCalls.Call[] memory)
    {
        router.setRate(from, to, amountOut, amount);
        return TradeCalls.pair(
            TradeCalls.approve(from, address(router), amount),
            TradeCalls.exactInputSingle(address(router), from, to, SPACING, account, amount, 1)
        );
    }

    function _three(UserOpCalls.Call memory a, UserOpCalls.Call memory b, UserOpCalls.Call memory c)
        private
        pure
        returns (UserOpCalls.Call[] memory calls)
    {
        calls = new UserOpCalls.Call[](3);
        (calls[0], calls[1], calls[2]) = (a, b, c);
    }
}
