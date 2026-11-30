// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {Vm} from "forge-std/Vm.sol";
import {ERC4337} from "solady/accounts/ERC4337.sol";

import {IPolicy} from "namera/policies/interfaces/IPolicy.sol";
import {UserOpCalls} from "namera/policies/lib/UserOpCalls.sol";
import {PermissionId} from "namera/smart-sessions/DataTypes.sol";
import {ISmartSession} from "namera/smart-sessions/ISmartSession.sol";

import {AccountTest} from "../utils/AccountTest.sol";
import {Agents} from "../utils/Agents.sol";
import {Base} from "../utils/Base.sol";
import {BytecodeFixtures} from "../utils/BytecodeFixtures.sol";
import {IEntryPoint} from "../utils/IEntryPoint.sol";
import {TradeCalls} from "../utils/TradeCalls.sol";

/// @notice `TradePolicy` in the stack it runs in on Base: an agent's operation sent to the EntryPoint, validated by
/// Kernel through Smart Sessions, which calls the policy and hands its time bounds to the EntryPoint. The account stack
/// is Base's own bytecode (`BytecodeFixtures`); tokens and routers have no code here, so calls to them succeed doing
/// nothing, and what's checked is validation and its effects.
contract TradePolicyAccountTest is AccountTest {
    /// @dev Monday 2026-11-30 13:20 UTC.
    uint256 internal constant NOW = 1_796_040_000;

    PermissionId internal permissionId;
    /// @dev The configuration id Smart Sessions gave `TradePolicy` for the session, from its `PolicySet` event.
    bytes32 internal configId;

    function setUp() public {
        vm.chainId(Base.CHAIN_ID);
        vm.warp(NOW);
        BytecodeFixtures.install();
        setUpAccount();
        vm.recordLogs();
        permissionId = enable(agentSession(Agents.momentum(), keccak256("momentum")));
        configId = policySetId(vm.getRecordedLogs());
    }

    function test_anAgentsBuyIsIncludedAndCharged() public {
        ERC4337.PackedUserOperation memory op = agentOp(permissionId, buyNvda(400e6), NOW);
        bytes32 hash = entryPoint.getUserOpHash(op);

        vm.expectEmit(true, true, true, false, address(entryPoint));
        emit IEntryPoint.UserOperationEvent(hash, account, address(0), 0, true, 0, 0);
        handle(op);

        assertEq(policy.spent(configId, address(smartSession), account, NOW), 400e6, "charged through the session");
    }

    function test_anOperationThePolicyRefusesIsRejectedNamingThePolicy() public {
        UserOpCalls.Call[] memory calls = buyNvda(400e6);
        calls[0] = TradeCalls.approve(Base.USDC, Base.METADEX_ROUTER, type(uint256).max);
        ERC4337.PackedUserOperation memory op = agentOp(permissionId, calls, NOW);

        // Smart Sessions reverts naming the refusing policy; the EntryPoint passes it on.
        bytes memory violation =
            abi.encodeWithSelector(ISmartSession.PolicyViolation.selector, permissionId, address(policy));
        vm.expectRevert(abi.encodeWithSelector(IEntryPoint.FailedOpWithRevert.selector, 0, "AA23 reverted", violation));
        handle(op);
    }

    function test_aBuyStatingAnotherDayIsRejectedByTheEntryPoint() public {
        ERC4337.PackedUserOperation memory op = agentOp(permissionId, buyNvda(400e6), NOW - 1 days);

        vm.expectRevert(abi.encodeWithSelector(IEntryPoint.FailedOp.selector, 0, "AA22 expired or not due"));
        handle(op);
    }

    function test_aSessionRenewedWithTheSameConfigurationWritesNoNewData() public {
        address first = policy.configOf(configId, address(smartSession), account);
        (agent, agentKey) = makeAddrAndKey("renewed agent key");

        vm.recordLogs();
        enable(agentSession(Agents.momentum(), keccak256("momentum, renewed")));
        bytes32 renewed = policySetId(vm.getRecordedLogs());

        assertTrue(renewed != configId, "a new session");
        assertEq(policy.configOf(renewed, address(smartSession), account), first, "the same data contract");
    }

    function buyNvda(uint256 usdc) internal view returns (UserOpCalls.Call[] memory) {
        return TradeCalls.pair(
            TradeCalls.approve(Base.USDC, Base.METADEX_ROUTER, usdc),
            TradeCalls.exactInputSingle(
                Base.METADEX_ROUTER, Base.USDC, Base.NVDA, Base.STOCK_USDC_SPACING, account, usdc, 1
            )
        );
    }

    function policySetId(Vm.Log[] memory logs) internal view returns (bytes32) {
        for (uint256 i; i < logs.length; ++i) {
            if (logs[i].emitter == address(policy) && logs[i].topics[0] == IPolicy.PolicySet.selector) {
                (bytes32 id,,) = abi.decode(logs[i].data, (bytes32, address, address));
                return id;
            }
        }
        revert("no PolicySet");
    }
}
