// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {ERC4337} from "solady/accounts/ERC4337.sol";

import {IExecutionPolicy} from "namera/hooks/interfaces/IExecutionPolicy.sol";
import {IPolicy, IUserOpPolicy} from "namera/policies/interfaces/IPolicy.sol";

import {AgentConfigs} from "../../../../src/core/AgentConfigs.sol";
import {TradeGuard} from "../../../../src/core/TradeGuard.sol";
import {AgentConfig} from "../../../../src/core/libraries/AgentConfig.sol";
import {GuardTest} from "../../../utils/GuardTest.sol";

/// @notice Configuring an agent in both of its session's slots: published once through `AgentConfigs` (whose checks
/// are `AgentConfigsTest`'s), both slots pointing at it.
contract ConfigureTest is GuardTest {
    function test_bothSlotsReadOneStoredConfiguration() public {
        vm.expectEmit(address(guard));
        emit IPolicy.PolicySet(SESSION, SMART_SESSIONS, account);
        configure(trader());

        address validation = guard.configOf(SESSION, SMART_SESSIONS, account);
        assertTrue(validation != address(0), "stored");
        assertEq(guard.configOf(EXECUTION, hook, account), validation, "the same data contract for both");
    }

    /// @dev Only `SessionHook` runs the checks after the calls, so a configuration naming another hook is refused.
    function test_aConfigurationNamingAnotherHookIsRefused() public {
        AgentConfig.Init memory init = trader();
        init.hook = makeAddr("another hook");

        vm.expectRevert(abi.encodeWithSelector(TradeGuard.UnknownHook.selector, init.hook));
        vm.prank(SMART_SESSIONS);
        guard.initializeWithMultiplexer(account, SESSION, abi.encode(init));
    }

    function test_theGuardIsBothKindsOfPolicy() public view {
        assertTrue(guard.supportsInterface(type(IUserOpPolicy).interfaceId), "user operation policy");
        assertTrue(guard.supportsInterface(type(IExecutionPolicy).interfaceId), "execution policy");
        assertTrue(guard.supportsInterface(type(IPolicy).interfaceId), "policy");
        assertTrue(guard.supportsInterface(0x01ffc9a7), "ERC-165");
        assertFalse(guard.supportsInterface(0xdeadbeef), "anything else");
    }

    function test_aConfigurationTheModuleRefusesIsRefused() public {
        AgentConfig.Init memory init = trader();
        init.catalog = makeAddr("not published");
        vm.expectRevert(abi.encodeWithSelector(AgentConfigs.CatalogNotPublished.selector, init.catalog));
        vm.prank(SMART_SESSIONS);
        guard.initializeWithMultiplexer(account, SESSION, abi.encode(init));
    }

    function test_theSlotsPointAtWhatTheModulePublished() public {
        configure(trader());

        assertEq(guard.configOf(SESSION, SMART_SESSIONS, account), configs.addressOf(abi.encode(trader())));
    }

    function test_anUnconfiguredSessionIsNotInitialized() public {
        ERC4337.PackedUserOperation memory op;
        op.sender = account;
        vm.expectRevert(abi.encodeWithSelector(IPolicy.PolicyNotInitialized.selector, SESSION, SMART_SESSIONS, account));
        vm.prank(SMART_SESSIONS);
        guard.checkUserOpPolicy(SESSION, op);

        vm.expectRevert(abi.encodeWithSelector(IPolicy.PolicyNotInitialized.selector, EXECUTION, hook, account));
        vm.prank(hook);
        guard.preCheck(EXECUTION, account, "");
    }

    function test_configuringAgainWithTheSameSettingsStoresNothingNew() public {
        configure(trader());
        address first = guard.configOf(SESSION, SMART_SESSIONS, account);

        vm.prank(SMART_SESSIONS);
        guard.initializeWithMultiplexer(account, keccak256("renewed"), abi.encode(trader()));

        assertEq(guard.configOf(keccak256("renewed"), SMART_SESSIONS, account), first);
    }
}
