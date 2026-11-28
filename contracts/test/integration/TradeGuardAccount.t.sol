// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {ERC4337} from "solady/accounts/ERC4337.sol";

import {SessionHook} from "namera/hooks/SessionHook.sol";
import {UserOpCalls} from "namera/policies/lib/UserOpCalls.sol";
import {PermissionId, PolicyData, Session} from "namera/smart-sessions/DataTypes.sol";
import {ISmartSession} from "namera/smart-sessions/ISmartSession.sol";

import {TradeGuard} from "../../src/TradeGuard.sol";
import {GuardConfig} from "../../src/lib/GuardConfig.sol";
import {Outcome} from "../../src/lib/Outcome.sol";
import {FairPrice} from "../../src/rules/FairPrice.sol";
import {SlippageBudget} from "../../src/rules/SlippageBudget.sol";
import {TradeSize} from "../../src/rules/TradeSize.sol";
import {AccountTest} from "../utils/AccountTest.sol";
import {Agents} from "../utils/Agents.sol";
import {Base} from "../utils/Base.sol";
import {BytecodeFixtures} from "../utils/BytecodeFixtures.sol";
import {IEntryPoint} from "../utils/IEntryPoint.sol";
import {TestFeed, TestRouter, TestToken} from "../utils/StandIns.sol";
import {TradeCalls} from "../utils/TradeCalls.sol";

/// @notice `TradeGuard` in the stack it runs in on Base: Smart Sessions validates the agent's operation with
/// `TradePolicy` and `SessionHook`, then Kernel runs it through `executeUserOp` and `SessionHook` runs the guard around
/// its calls. The account stack is Base's own bytecode (`BytecodeFixtures`); USDC, NVDA and MetaDEX's router are
/// stand-ins at their addresses, so a swap moves real balances. NVDA is at $100.
contract TradeGuardAccountTest is AccountTest {
    /// @dev Monday 2026-11-30 13:20 UTC.
    uint256 internal constant NOW = 1_796_040_000;

    TradeGuard internal guard;
    TestRouter internal router = TestRouter(Base.METADEX_ROUTER);
    PermissionId internal permissionId;

    function setUp() public {
        vm.chainId(Base.CHAIN_ID);
        vm.warp(NOW);
        BytecodeFixtures.install();
        vm.etch(Base.USDC, address(new TestToken("USDC", 6)).code);
        vm.etch(Base.NVDA, address(new TestToken("NVDA", 8)).code);
        vm.etch(Base.METADEX_ROUTER, address(new TestRouter()).code);

        TestFeed sequencer = new TestFeed();
        sequencer.set(0, NOW - 2 hours, NOW - 2 hours);
        guard = new TradeGuard(Base.USDC, address(sequencer), 1 hours);
        setUpGuardedAccount();
        TestToken(Base.USDC).mint(account, 1000e6);
        permissionId = enable(guardedSession());
    }

    function test_aFairBuyIsIncludedAndItsLossCharged() public {
        // $100.50 for one share worth $100.
        router.setRate(Base.USDC, Base.NVDA, 1e8, 100.5e6);
        ERC4337.PackedUserOperation memory op = guardedOp(permissionId, buyNvda(100.5e6), NOW);

        vm.expectEmit(true, true, true, false, address(entryPoint));
        emit IEntryPoint.UserOperationEvent(entryPoint.getUserOpHash(op), account, address(0), 0, true, 0, 0);
        handle(op);

        assertEq(TestToken(Base.NVDA).balanceOf(account), 1e8, "the share bought");
        (uint256 used,) = guard.slippageLedger(Agents.MOMENTUM, Base.SESSION_HOOK, account);
        assertEq(used, 0.5e6, "the $0.50 lost, charged to the agent");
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
        vm.expectEmit(true, true, true, false, address(entryPoint));
        emit IEntryPoint.UserOperationEvent(hash, account, address(0), 0, false, 0, 0);
        handle(op);

        assertEq(TestToken(Base.USDC).balanceOf(account), 1000e6, "the cash kept");
        assertEq(TestToken(Base.NVDA).balanceOf(account), 0, "no share bought");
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

    /// @dev Momentum's session, with `SessionHook` among its user operation policies running the guard: trades of $5
    /// to $1,000, a 1% collar, $40 of slippage a week, in the traded scope over NVDA.
    function guardedSession() internal returns (Session memory session) {
        GuardConfig.Init memory init;
        init.version = GuardConfig.VERSION;
        init.mode = Outcome.BOTH;
        init.scope = GuardConfig.TRADED;
        init.prices = Outcome.Prices({tradeWhilePaused: false, liveAge: 26 hours, pausedAge: 80 hours});
        TestFeed feed = new TestFeed();
        feed.set(100e8, NOW - 60, NOW - 60);
        init.markets = new GuardConfig.Market[](1);
        init.markets[0] = GuardConfig.Market(Base.NVDA, address(feed), true);
        init.rules = new GuardConfig.Rule[](3);
        init.rules[0] = GuardConfig.Rule(GuardConfig.TRADE_SIZE, abi.encode(TradeSize.Config(5e6, 1000e6)));
        init.rules[1] = GuardConfig.Rule(GuardConfig.FAIR_PRICE, abi.encode(FairPrice.Config(100, 50)));
        init.rules[2] = GuardConfig.Rule(GuardConfig.SLIPPAGE_BUDGET, abi.encode(SlippageBudget.Config(40e6, 7 days)));
        init.agent = Agents.MOMENTUM;

        SessionHook.ExecutionPolicyData[] memory executionPolicies = new SessionHook.ExecutionPolicyData[](1);
        executionPolicies[0] = SessionHook.ExecutionPolicyData(address(guard), abi.encode(init));
        session = agentSession(Agents.momentum(), keccak256("momentum, guarded"));
        PolicyData[] memory userOpPolicies = new PolicyData[](2);
        userOpPolicies[0] = session.userOpPolicies[0];
        userOpPolicies[1] = PolicyData(Base.SESSION_HOOK, abi.encode(executionPolicies));
        session.userOpPolicies = userOpPolicies;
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

