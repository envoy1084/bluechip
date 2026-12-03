// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {ERC4337} from "solady/accounts/ERC4337.sol";

import {SessionHook} from "namera/hooks/SessionHook.sol";
import {PolicyStorage} from "namera/policies/lib/PolicyStorage.sol";
import {UserOpCalls} from "namera/policies/lib/UserOpCalls.sol";
import {PermissionId} from "namera/smart-sessions/DataTypes.sol";
import {ISmartSession} from "namera/smart-sessions/ISmartSession.sol";

import {AgentConfig} from "../../src/core/libraries/AgentConfig.sol";
import {Catalog} from "../../src/core/libraries/Catalog.sol";
import {BpsFee} from "../../src/fees/BpsFee.sol";
import {FairPrice} from "../../src/rules/standard/FairPrice.sol";
import {AccountTest} from "../utils/AccountTest.sol";
import {Agents} from "../utils/Agents.sol";
import {Base} from "../utils/Base.sol";
import {BytecodeFixtures} from "../utils/BytecodeFixtures.sol";
import {IEntryPoint} from "../utils/IEntryPoint.sol";
import {TestFeed, TestRouter, TestToken} from "../utils/StandIns.sol";
import {TradeCalls} from "../utils/TradeCalls.sol";

/// @notice `TradeGuard` in the stack it runs in on Base, in both of a session's slots: Smart Sessions validates the
/// agent's operation with it, then Kernel runs the operation through `executeUserOp` and `SessionHook` runs it around
/// the calls. The account stack is Base's own bytecode (`BytecodeFixtures`); USDC, the stocks and MetaDEX's router are
/// stand-ins at their addresses, so a swap moves real balances. NVDA is at $100; the catalog's fee is at most 0.5%.
contract TradeGuardAccountTest is AccountTest {
    /// @dev Monday 2026-11-30 13:20 UTC.
    uint256 internal constant NOW = 1_796_040_000;

    TestRouter internal router = TestRouter(Base.METADEX_ROUTER);
    PermissionId internal permissionId;
    address internal catalog;
    address internal treasury = makeAddr("treasury");

    function setUp() public {
        vm.chainId(Base.CHAIN_ID);
        vm.warp(NOW);
        BytecodeFixtures.install();
        vm.etch(Base.USDC, address(new TestToken("USDC", 6)).code);
        address[4] memory stocks = [Base.NVDA, Base.MSTR, Base.AAPL, Base.TSLA];
        address[4] memory feeds;
        for (uint256 i; i < 4; ++i) {
            vm.etch(stocks[i], address(new TestToken("STOCK", 8)).code);
            TestFeed feed = new TestFeed();
            feed.set(100e8, NOW - 60, NOW - 60);
            feeds[i] = address(feed);
        }
        vm.etch(Base.METADEX_ROUTER, address(new TestRouter()).code);
        TestFeed sequencer = new TestFeed();
        sequencer.set(0, NOW - 2 hours, NOW - 2 hours);

        setUpGuardedAccount();
        Catalog.Init memory init = Agents.catalog(
            Agents.Adapters(address(slipstream), address(kyber), address(zeroEx)), address(sequencer), feeds
        );
        init.fee = Catalog.Fee(address(new BpsFee()), abi.encode(treasury, uint16(50)));
        catalog = publish(init);
        TestToken(Base.USDC).mint(account, 5000e6);
        permissionId = enable(
            agentSession(Agents.momentum(catalog, address(rules), Base.SESSION_HOOK), keccak256("momentum"), true)
        );
    }

    function test_aFairBuyIsIncludedAndItsLossCharged() public {
        // $100.50 for one share worth $100.
        router.setRate(Base.USDC, Base.NVDA, 1e8, 100.5e6);
        ERC4337.PackedUserOperation memory op = guardedOp(permissionId, buyNvda(100.5e6), NOW);

        vm.expectEmit(true, true, true, false, address(entryPoint));
        emit IEntryPoint.UserOperationEvent(entryPoint.getUserOpHash(op), account, address(0), 0, true, 0, 0);
        handle(op);

        assertEq(TestToken(Base.NVDA).balanceOf(account), 1e8, "the share bought");
        (uint256 used,) = rules.slippageLedger(address(guard), momentumKey(), account);
        assertEq(used, 0.5e18, "the $0.50 lost, charged to the agent");
        assertEq(guard.spent(Agents.MOMENTUM, Base.SESSION_HOOK, account, NOW), 100.5e6, "the cash spent today");
    }

    function test_aBuyTheGuardRefusesIsIncludedButUndone() public {
        // $103 for one share worth $100: past the 1% collar.
        router.setRate(Base.USDC, Base.NVDA, 1e8, 103e6);
        ERC4337.PackedUserOperation memory op = guardedOp(permissionId, buyNvda(103e6), NOW);
        bytes32 hash = entryPoint.getUserOpHash(op);
        bytes memory violation = abi.encodeWithSelector(
            SessionHook.ExecutionPolicyViolation.selector,
            permissionId,
            address(guard),
            abi.encodePacked(FairPrice.UnfairPrice.selector)
        );

        vm.expectEmit(true, true, false, true, address(entryPoint));
        emit IEntryPoint.UserOperationRevertReason(hash, account, op.nonce, violation);
        handle(op);

        assertEq(TestToken(Base.USDC).balanceOf(account), 5000e6, "the cash kept");
        assertEq(TestToken(Base.NVDA).balanceOf(account), 0, "no share bought");
        assertEq(guard.spent(Agents.MOMENTUM, Base.SESSION_HOOK, account, NOW), 0, "nothing charged to the day");
    }

    function test_aBuyOverTheMostPerStockFailsValidationNamingTheGuard() public {
        router.setRate(Base.USDC, Base.NVDA, 1e8, 100e6);
        ERC4337.PackedUserOperation memory op = guardedOp(permissionId, buyNvda(501e6), NOW);

        bytes memory violation =
            abi.encodeWithSelector(ISmartSession.PolicyViolation.selector, permissionId, address(guard));
        vm.expectRevert(abi.encodeWithSelector(IEntryPoint.FailedOpWithRevert.selector, 0, "AA23 reverted", violation));
        handle(op);
    }

    /// @dev Without `SessionHook` the guard's checks after the calls never run. The same agent's first session ran
    /// them (`setUp`), and that lends the second one nothing.
    function test_aLaterSessionOfTheAgentListingTheGuardWithoutItsHookFailsValidation() public {
        AgentConfig.Init memory init = Agents.momentum(catalog, address(rules), Base.SESSION_HOOK);
        PermissionId unhooked = enable(agentSession(init, keccak256("no hook"), false));
        router.setRate(Base.USDC, Base.NVDA, 1e8, 100e6);
        ERC4337.PackedUserOperation memory op = agentOp(unhooked, buyNvda(100e6), NOW);

        bytes memory violation =
            abi.encodeWithSelector(ISmartSession.PolicyViolation.selector, unhooked, address(guard));
        vm.expectRevert(abi.encodeWithSelector(IEntryPoint.FailedOpWithRevert.selector, 0, "AA23 reverted", violation));
        handle(op);
    }

    function test_theDayChargedInExecutionIsReadByValidation() public {
        router.setRate(Base.USDC, Base.NVDA, 1e8, 100e6);
        for (uint256 i; i < 4; ++i) {
            handle(guardedOp(permissionId, buyNvda(500e6), NOW));
        }
        assertEq(guard.spent(Agents.MOMENTUM, Base.SESSION_HOOK, account, NOW), 2000e6, "the day's budget spent");

        ERC4337.PackedUserOperation memory op = guardedOp(permissionId, buyNvda(5e6), NOW);
        bytes memory violation =
            abi.encodeWithSelector(ISmartSession.PolicyViolation.selector, permissionId, address(guard));
        vm.expectRevert(abi.encodeWithSelector(IEntryPoint.FailedOpWithRevert.selector, 0, "AA23 reverted", violation));
        handle(op);
    }

    function test_aBuyEndingWithItsFeeIsIncludedAndTheFeePaid() public {
        router.setRate(Base.USDC, Base.NVDA, 1e8, 100e6);
        UserOpCalls.Call[] memory calls = new UserOpCalls.Call[](3);
        UserOpCalls.Call[] memory buy = buyNvda(100e6);
        (calls[0], calls[1]) = (buy[0], buy[1]);
        calls[2] = UserOpCalls.Call(Base.USDC, 0, abi.encodeWithSignature("transfer(address,uint256)", treasury, 0.5e6));

        handle(guardedOp(permissionId, calls, NOW));

        assertEq(TestToken(Base.NVDA).balanceOf(account), 1e8, "the share bought");
        assertEq(TestToken(Base.USDC).balanceOf(treasury), 0.5e6, "the fee paid");
        assertEq(guard.spent(Agents.MOMENTUM, Base.SESSION_HOOK, account, NOW), 100.5e6, "the day charged both");
    }

    function test_anAgentSendsOnItsOwnLaneOnly() public {
        AgentConfig.Init memory init = Agents.momentum(catalog, address(rules), Base.SESSION_HOOK);
        init.agent = keccak256("another agent");
        init.lane = 3;
        PermissionId other = enable(agentSession(init, keccak256("another agent"), true));
        router.setRate(Base.USDC, Base.NVDA, 1e8, 100e6);

        handle(guardedOp(other, buyNvda(100e6), NOW, 3));
        assertEq(TestToken(Base.NVDA).balanceOf(account), 1e8, "included on lane 3");

        ERC4337.PackedUserOperation memory op = guardedOp(other, buyNvda(100e6), NOW, 0);
        bytes memory violation = abi.encodeWithSelector(ISmartSession.PolicyViolation.selector, other, address(guard));
        vm.expectRevert(abi.encodeWithSelector(IEntryPoint.FailedOpWithRevert.selector, 0, "AA23 reverted", violation));
        handle(op);
    }

    function test_anUntaggedOperationOfAGuardedSessionIsRejectedNamingTheHook() public {
        router.setRate(Base.USDC, Base.NVDA, 1e8, 100e6);
        ERC4337.PackedUserOperation memory op = agentOp(permissionId, buyNvda(100e6), NOW);
        op.callData = abi.encodePacked(EXECUTE_USER_OP, op.callData);
        op.signature = agentOp(permissionId, op.callData).signature;

        bytes memory violation =
            abi.encodeWithSelector(ISmartSession.PolicyViolation.selector, permissionId, Base.SESSION_HOOK);
        vm.expectRevert(abi.encodeWithSelector(IEntryPoint.FailedOpWithRevert.selector, 0, "AA23 reverted", violation));
        handle(op);
    }

    function momentumKey() internal pure returns (bytes32) {
        return PolicyStorage.configKey(Agents.MOMENTUM, Base.SESSION_HOOK);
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
