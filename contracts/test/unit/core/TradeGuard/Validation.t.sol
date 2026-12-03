// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {ERC4337} from "solady/accounts/ERC4337.sol";

import {VALIDATION_FAILED, VALIDATION_SUCCESS} from "namera/policies/lib/PolicyBase.sol";
import {UserOpCalls} from "namera/policies/lib/UserOpCalls.sol";
import {LibERC7579} from "solady/accounts/LibERC7579.sol";

import {AgentConfig} from "../../../../src/core/libraries/AgentConfig.sol";
import {Catalog} from "../../../../src/core/libraries/Catalog.sol";
import {IPriceSource} from "../../../../src/interfaces/IPriceSource.sol";
import {GuardTest} from "../../../utils/GuardTest.sol";
import {Rules} from "../../../utils/Rules.sol";
import {RevertingVenue} from "../../../utils/StandIns.sol";
import {TradeCalls} from "../../../utils/TradeCalls.sol";

/// @notice Validation, as Smart Sessions runs it: the calls' shape (price updates, then legs, each its setup calls and
/// a venue call), the venues, the kind of each trade and the cash limits. A refusal fails validation (the bundler
/// drops it, at no cost); it never reverts.
contract ValidationTest is GuardTest {
    function setUp() public override {
        super.setUp();
        configure(trader());
    }

    // What passes.

    function test_aBuyWithinTheLimitsPasses() public {
        assertEq(validate(buy(address(stocks[0]), 1000e6, 10e8)), VALIDATION_SUCCESS);
    }

    function test_aSalePasses() public {
        assertEq(validate(sell(address(stocks[0]), 1e8, 100e6)), VALIDATION_SUCCESS);
    }

    function test_buysOfTwoStocksTogetherWithinTheMostPerOperationPass() public {
        assertEq(validate(pairs(buy(address(stocks[0]), 500e6, 5e8), buy(address(stocks[1]), 500e6, 2.5e8))), 0);
    }

    function test_buysOfTwoStocksTogetherOverTheMostPerOperationFail() public {
        assertEq(validate(pairs(buy(address(stocks[0]), 600e6, 6e8), buy(address(stocks[1]), 500e6, 2.5e8))), 1);
    }

    function test_aSwitchBetweenTradableStocksPasses() public {
        assertEq(validate(switchCall(address(stocks[0]), address(stocks[1]), 1e8)), VALIDATION_SUCCESS);
    }

    function test_aPriceUpdateForASourcedAssetBeforeTheTradePasses() public {
        configure(withSourced(trader()));
        UserOpCalls.Call[] memory calls = prepend(update(address(source)), buy(address(sourced), 100e6, 4e18));
        assertEq(validate(calls), VALIDATION_SUCCESS);
    }

    // The cash limits.

    function test_aBuyOverTheMostPerStockFails() public {
        assertEq(validate(buy(address(stocks[0]), 1000e6 + 1, 10e8)), VALIDATION_FAILED);
    }

    function test_twoBuysOfOneStockOverItsMostFail() public {
        assertEq(validate(pairs(buy(address(stocks[0]), 600e6, 6e8), buy(address(stocks[0]), 600e6, 6e8))), 1);
    }

    function test_aBuyPastWhatsLeftOfTheDayFails() public {
        run(buy(address(stocks[0]), 1000e6, 10e8));
        run(buy(address(stocks[0]), 1000e6, 10e8));
        run(buy(address(stocks[0]), 1000e6, 10e8));
        run(buy(address(stocks[0]), 1000e6, 10e8));
        run(buy(address(stocks[0]), 950e6, 9.5e8));

        assertEq(validate(buy(address(stocks[0]), 100e6, 1e8)), VALIDATION_FAILED, "$50 left today");
        assertEq(validate(buy(address(stocks[0]), 50e6, 0.5e8)), VALIDATION_SUCCESS, "exactly what's left");
    }

    function test_withoutAStatedTimeTheDayIsLeftToExecution() public {
        configure(withDailyCash(trader(), 0));
        bytes memory callData = TradeCalls.executeWithoutTime(buy(address(stocks[0]), 100e6, 1e8));
        assertEq(validate(callData), VALIDATION_SUCCESS);
    }

    function test_theNextDayStartsAfresh() public {
        configure(withDailyCash(trader(), 100e6));
        run(buy(address(stocks[0]), 100e6, 1e8));
        vm.warp(NOW + 1 days);
        assertEq(validate(buy(address(stocks[0]), 100e6, 1e8)), VALIDATION_SUCCESS);
    }

    // The agent's lane.

    function test_anOperationOnTheAgentsLanePasses() public {
        configure(withLane(trader(), 7));
        assertEq(
            validate(TradeCalls.execute(buy(address(stocks[0]), 100e6, 1e8), NOW), nonceOn(7, 3)), VALIDATION_SUCCESS
        );
    }

    function test_anOperationOnAnotherLaneFails() public {
        configure(withLane(trader(), 7));
        bytes memory callData = TradeCalls.execute(buy(address(stocks[0]), 100e6, 1e8), NOW);
        assertEq(validate(callData, nonceOn(0, 3)), VALIDATION_FAILED, "lane 0");
        assertEq(validate(callData, nonceOn(8, 3)), VALIDATION_FAILED, "the next lane");
        assertEq(validate(callData, nonceOn(7 << 8, 3)), VALIDATION_FAILED, "the lane's byte shifted");
    }

    // What the agent may trade.

    function test_aStockHeldButNotTradableFails() public {
        assertEq(validate(buy(address(stocks[2]), 100e6, 2e8)), VALIDATION_FAILED);
    }

    function test_anAssetThatIsntTheAgentsFails() public {
        assertEq(validate(buy(address(sourced), 100e6, 4e18)), VALIDATION_FAILED);
    }

    function test_aSellOnlyAgentBuyingFails() public {
        configure(withMode(trader(), AgentConfig.SELL));
        assertEq(validate(buy(address(stocks[0]), 100e6, 1e8)), VALIDATION_FAILED);
    }

    function test_aBuyOnlyAgentSellingFails() public {
        configure(withMode(trader(), AgentConfig.BUY));
        assertEq(validate(sell(address(stocks[0]), 1e8, 100e6)), VALIDATION_FAILED);
    }

    function test_aSellOnlyAgentSwitchingFails() public {
        configure(withMode(trader(), AgentConfig.SELL));
        assertEq(validate(switchCall(address(stocks[0]), address(stocks[1]), 1e8)), VALIDATION_FAILED);
    }

    function test_aSwitchInvolvingAnUnpricedAssetFails() public {
        configure(withUnpriced(trader()));
        assertEq(validate(switchCall(address(stocks[0]), address(unpriced), 1e8)), VALIDATION_FAILED);
    }

    function test_anUnpricedBuyThroughATransparentVenuePasses() public {
        configure(withUnpriced(trader()));
        assertEq(validate(buy(address(unpriced), 100e6, 1e8)), VALIDATION_SUCCESS);
    }

    // The venues.

    function test_aVenueTheCatalogListsButTheAgentDoesntFails() public {
        UserOpCalls.Call[] memory calls = TradeCalls.pair(
            TradeCalls.approve(address(usdc), allowanceHolder, 100e6),
            TradeCalls.zeroExExec(allowanceHolder, settler, address(usdc), 100e6, account, address(stocks[0]), 1)
        );
        assertEq(validate(calls), VALIDATION_FAILED);
    }

    function test_aCallToAnUnlistedContractFails() public {
        UserOpCalls.Call[] memory calls = buy(address(stocks[0]), 100e6, 1e8);
        calls[1].target = makeAddr("another router");
        calls[0] = TradeCalls.approve(address(usdc), calls[1].target, 100e6);
        assertEq(validate(calls), VALIDATION_FAILED);
    }

    function test_anAdapterThatRevertsRefusesTheCall() public {
        Catalog.Init memory init = catalogInit();
        init.venues[SLIPSTREAM].adapter = address(new RevertingVenue());
        AgentConfig.Init memory agent = trader();
        agent.catalog = catalogs.publish(abi.encode(init));
        configure(agent);

        assertEq(validate(buy(address(stocks[0]), 100e6, 1e8)), VALIDATION_FAILED);
    }

    // The calls' shape.

    function test_anApprovalOfAnotherAmountFails() public {
        UserOpCalls.Call[] memory calls = buy(address(stocks[0]), 100e6, 1e8);
        calls[0] = TradeCalls.approve(address(usdc), address(router), 101e6);
        assertEq(validate(calls), VALIDATION_FAILED);
    }

    function test_anApprovalToAnotherSpenderFails() public {
        UserOpCalls.Call[] memory calls = buy(address(stocks[0]), 100e6, 1e8);
        calls[0] = TradeCalls.approve(address(usdc), makeAddr("someone"), 100e6);
        assertEq(validate(calls), VALIDATION_FAILED);
    }

    function test_anApprovalOfAnotherTokenFails() public {
        UserOpCalls.Call[] memory calls = buy(address(stocks[0]), 100e6, 1e8);
        calls[0] = TradeCalls.approve(address(stocks[1]), address(router), 100e6);
        assertEq(validate(calls), VALIDATION_FAILED);
    }

    function test_aCallSendingValueFails() public {
        UserOpCalls.Call[] memory calls = buy(address(stocks[0]), 100e6, 1e8);
        calls[1].value = 1;
        assertEq(validate(calls), VALIDATION_FAILED);
    }

    function test_anApprovalWithNoVenueCallFails() public {
        UserOpCalls.Call[] memory calls = new UserOpCalls.Call[](1);
        calls[0] = TradeCalls.approve(address(usdc), address(router), 100e6);
        assertEq(validate(calls), VALIDATION_FAILED);
    }

    function test_noCallsFail() public {
        assertEq(validate(new UserOpCalls.Call[](0)), VALIDATION_FAILED);
    }

    function test_moreLegsThanTheAgentsMostFail() public {
        configure(withMaxLegs(trader(), 1));
        assertEq(validate(pairs(buy(address(stocks[0]), 100e6, 1e8), buy(address(stocks[1]), 100e6, 0.5e8))), 1);
    }

    // What only the guard keeps, whatever an adapter reads.

    /// @dev The agent's first session set its execution slot; a later one of the same agent sets only its validation.
    function test_aLaterSessionOfTheSameAgentWithoutItsExecutionSlotFails() public {
        bytes32 later = keccak256("later session");
        vm.prank(SMART_SESSIONS);
        guard.initializeWithMultiplexer(account, later, abi.encode(trader()));

        ERC4337.PackedUserOperation memory op;
        op.sender = account;
        op.callData = TradeCalls.execute(buy(address(stocks[0]), 100e6, 1e8), block.timestamp);
        vm.prank(SMART_SESSIONS);
        assertEq(guard.checkUserOpPolicy(later, op), VALIDATION_FAILED);
    }

    function test_aSessionWhoseExecutionSlotHoldsAnotherConfigurationFails() public {
        AgentConfig.Init memory other = trader();
        other.dailyCash = 1;
        vm.prank(hook);
        guard.initializeWithMultiplexer(account, EXECUTION, abi.encode(other));

        assertEq(validate(buy(address(stocks[0]), 100e6, 1e8)), VALIDATION_FAILED);
    }

    function test_anAgentWhoseExecutionSlotWasNeverSetFails() public {
        AgentConfig.Init memory init = trader();
        init.agent = keccak256("never armed");
        vm.prank(SMART_SESSIONS);
        guard.initializeWithMultiplexer(account, SESSION, abi.encode(init));

        assertEq(validate(buy(address(stocks[0]), 100e6, 1e8)), VALIDATION_FAILED);
    }

    /// @dev ERC-7579's `try` exec type carries on past a failing call: the guard would judge calls that didn't happen.
    function test_aBatchThatSkipsFailingCallsFails() public {
        bytes32 mode = LibERC7579.encodeMode(LibERC7579.CALLTYPE_BATCH, LibERC7579.EXECTYPE_TRY, bytes4(0), bytes22(0));
        UserOpCalls.Call[] memory calls = buy(address(stocks[0]), 100e6, 1e8);
        bytes memory callData =
            abi.encodePacked(abi.encodeWithSelector(TradeCalls.EXECUTE, mode, abi.encode(calls)), block.timestamp);

        assertEq(validate(callData), VALIDATION_FAILED);
    }

    function test_buysWhoseAmountsOverflowFailRatherThanRevert() public {
        UserOpCalls.Call[] memory calls =
            pairs(buy(address(stocks[0]), type(uint256).max, 1), buy(address(stocks[1]), 1, 1));

        assertEq(validate(calls), VALIDATION_FAILED);
    }

    function test_aSetupCallToTheAgentsRuleSetFails() public {
        assertEq(validate(withSetup(buy(address(stocks[0]), 100e6, 1e8), address(rules))), VALIDATION_FAILED);
    }

    function test_aSetupCallToTheFeeScheduleFails() public {
        assertEq(validate(withSetup(buy(address(stocks[0]), 100e6, 1e8), address(fees))), VALIDATION_FAILED);
    }

    function test_aPriceUpdateAmongALegsSetupFails() public {
        configure(withSourced(trader()));
        UserOpCalls.Call[] memory trade = buy(address(sourced), 100e6, 4e18);
        UserOpCalls.Call[] memory calls = new UserOpCalls.Call[](3);
        (calls[0], calls[1], calls[2]) = (trade[0], update(address(source)), trade[1]);

        assertEq(validate(calls), VALIDATION_FAILED);
    }

    function test_aPriceUpdateSendingValueFails() public {
        configure(withSourced(trader()));
        UserOpCalls.Call memory call = update(address(source));
        call.value = 1;
        assertEq(validate(prepend(call, buy(address(sourced), 100e6, 4e18))), VALIDATION_FAILED);
    }

    function test_aPriceUpdateToAnotherContractFails() public {
        configure(withSourced(trader()));
        assertEq(
            validate(prepend(update(makeAddr("not the source")), buy(address(sourced), 100e6, 4e18))), VALIDATION_FAILED
        );
    }

    function test_aPriceUpdateAfterTheTradeFails() public {
        configure(withSourced(trader()));
        UserOpCalls.Call[] memory trade = buy(address(sourced), 100e6, 4e18);
        UserOpCalls.Call[] memory calls = new UserOpCalls.Call[](3);
        (calls[0], calls[1], calls[2]) = (trade[0], trade[1], update(address(source)));
        assertEq(validate(calls), VALIDATION_FAILED);
    }

    function test_aCashPriceUpdateBeforeTheTradePasses() public {
        Catalog.Init memory catalogInit_ = catalogInit();
        catalogInit_.cashPrice = Catalog.Price(Catalog.SOURCE, Catalog.ALWAYS, address(source));
        source.set(address(usdc), 1e18, NOW, true);
        AgentConfig.Init memory init = trader();
        init.catalog = catalogs.publish(abi.encode(catalogInit_));
        configure(init);

        UserOpCalls.Call memory cashUpdate = UserOpCalls.Call(
            address(source), 0, abi.encodeCall(IPriceSource.update, (abi.encode(address(usdc), 1e18, NOW)))
        );
        assertEq(validate(prepend(cashUpdate, buy(address(stocks[0]), 100e6, 1e8))), VALIDATION_SUCCESS);
    }

    function test_aCashPriceUpdateWhenCashIsntSourcedFails() public {
        UserOpCalls.Call memory cashUpdate = UserOpCalls.Call(
            address(source), 0, abi.encodeCall(IPriceSource.update, (abi.encode(address(usdc), 1e18, NOW)))
        );
        assertEq(validate(prepend(cashUpdate, buy(address(stocks[0]), 100e6, 1e8))), VALIDATION_FAILED);
    }

    function test_morePriceUpdatesThanAssetsFail() public {
        configure(withSourced(trader()));
        UserOpCalls.Call[] memory calls = buy(address(sourced), 100e6, 4e18);
        for (uint256 i; i < 4; ++i) {
            calls = prepend(update(address(source)), calls);
        }
        assertEq(validate(calls), VALIDATION_FAILED);
    }

    // Helpers.

    /// @dev The trader with stock 2 swapped for the sourced asset, tradable.
    function withSourced(AgentConfig.Init memory init) internal pure returns (AgentConfig.Init memory) {
        init.assets[2] = SOURCED;
        init.tradable = 0x7;
        return init;
    }

    function withLane(AgentConfig.Init memory init, uint16 lane) internal pure returns (AgentConfig.Init memory) {
        init.lane = lane;
        return init;
    }

    /// @dev The nonce of an operation through Smart Sessions on `lane`: Kernel's key (mode, validator type, the
    /// validator, the lane) above the 64-bit sequence.
    function nonceOn(uint16 lane, uint64 sequence) internal pure returns (uint256) {
        uint192 key = uint192(bytes24(abi.encodePacked(bytes1(0), bytes1(0x01), SMART_SESSIONS, lane)));
        return uint256(key) << 64 | sequence;
    }

    function withMode(AgentConfig.Init memory init, uint8 mode) internal pure returns (AgentConfig.Init memory) {
        init.mode = mode;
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

    function withMaxLegs(AgentConfig.Init memory init, uint8 maxLegs) internal pure returns (AgentConfig.Init memory) {
        init.maxLegs = maxLegs;
        return init;
    }

    /// @dev `leg` (an approval and a venue call) with a call to `target` between them.
    function withSetup(UserOpCalls.Call[] memory leg, address target)
        internal
        pure
        returns (UserOpCalls.Call[] memory calls)
    {
        calls = new UserOpCalls.Call[](3);
        (calls[0], calls[1], calls[2]) =
        (leg[0], UserOpCalls.Call(target, 0, abi.encodeWithSelector(0x12345678)), leg[1]);
    }

    function update(address target) internal view returns (UserOpCalls.Call memory) {
        return UserOpCalls.Call(
            target, 0, abi.encodeCall(IPriceSource.update, (abi.encode(address(sourced), 25e18, block.timestamp)))
        );
    }

    function switchCall(address from, address to, uint256 amount) internal returns (UserOpCalls.Call[] memory) {
        router.setRate(from, to, amount, amount);
        return TradeCalls.pair(
            TradeCalls.approve(from, address(router), amount),
            TradeCalls.exactInputSingle(address(router), from, to, SPACING, account, amount, 1)
        );
    }

    function pairs(UserOpCalls.Call[] memory a, UserOpCalls.Call[] memory b)
        internal
        pure
        returns (UserOpCalls.Call[] memory)
    {
        return TradeCalls.pairs(a[0], a[1], b[0], b[1]);
    }

    function prepend(UserOpCalls.Call memory first, UserOpCalls.Call[] memory rest)
        internal
        pure
        returns (UserOpCalls.Call[] memory calls)
    {
        calls = new UserOpCalls.Call[](rest.length + 1);
        calls[0] = first;
        for (uint256 i; i < rest.length; ++i) {
            calls[i + 1] = rest[i];
        }
    }
}
