// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {Test, Vm} from "forge-std/Test.sol";

import {IPolicy} from "namera/policies/interfaces/IPolicy.sol";
import {VALIDATION_FAILED} from "namera/policies/lib/PolicyBase.sol";

import {RecoveryDelayPolicy} from "../../../src/recovery/RecoveryDelayPolicy.sol";

/// @notice A recovery key changes the account's owners only with a call the account asked for 48 hours before, once,
/// unless it was cancelled. Smart Sessions is the multiplexer; the call is adding an owner.
contract RecoveryDelayPolicyTest is Test {
    uint256 internal constant NOW = 1_796_040_000;
    bytes32 internal constant SESSION = keccak256("recovery session");

    address internal multiplexer = makeAddr("smart sessions");
    RecoveryDelayPolicy internal policy = new RecoveryDelayPolicy(multiplexer);
    address internal account = makeAddr("account");
    address internal validator = makeAddr("webauthn validator");
    bytes internal addOwner = abi.encodeWithSignature("addOwner(bytes32)", keccak256("new passkey"));

    function setUp() public {
        vm.warp(NOW);
        vm.prank(multiplexer);
        policy.initializeWithMultiplexer(account, SESSION, "");
    }

    function test_aRequestedCallIsDue48HoursAfterItsRequest() public {
        requestAddOwner();
        vm.warp(NOW + 1 hours);

        assertEq(check(0), ((NOW + 48 hours) << 208) | ((NOW + 48 hours + 14 days) << 160));
    }

    function test_aStrangerWithItsOwnConfigurationCantSpendTheRequest() public {
        requestAddOwner();
        address stranger = makeAddr("stranger");
        vm.startPrank(stranger);
        policy.initializeWithMultiplexer(account, SESSION, "");
        uint256 result = policy.checkAction(SESSION, account, validator, 0, addOwner);
        vm.stopPrank();

        assertEq(result, VALIDATION_FAILED);
        assertEq(policy.requestedAt(account, policy.callHash(validator, addOwner)), NOW);
    }

    function test_aCallNeverRequestedFails() public {
        assertEq(check(0), VALIDATION_FAILED);
    }

    function test_aRequestedCallSendingEthFails() public {
        requestAddOwner();

        assertEq(check(1), VALIDATION_FAILED);
    }

    function test_anotherAccountsRequestIsNotThisAccounts() public {
        bytes32[] memory callHashes = hashes();
        vm.prank(makeAddr("another account"));
        policy.request(callHashes);

        assertEq(check(0), VALIDATION_FAILED);
    }

    function test_aRequestIsUsedOnce() public {
        requestAddOwner();
        check(0);

        assertEq(check(0), VALIDATION_FAILED);
    }

    function test_askingAgainStartsTheWaitAgain() public {
        requestAddOwner();
        vm.warp(NOW + 47 hours);
        requestAddOwner();

        assertEq(check(0), ((NOW + 95 hours) << 208) | ((NOW + 95 hours + 14 days) << 160));
    }

    function test_aCancelledRequestFails() public {
        requestAddOwner();
        bytes32[] memory callHashes = hashes();
        vm.prank(account);
        policy.cancel(callHashes);

        assertEq(check(0), VALIDATION_FAILED);
    }

    function test_cancellingTwiceSucceedsAndReportsOneCancel() public {
        requestAddOwner();
        bytes32[] memory callHashes = hashes();
        vm.recordLogs();
        vm.startPrank(account);
        policy.cancel(callHashes);
        policy.cancel(callHashes);
        vm.stopPrank();

        Vm.Log[] memory logs = vm.getRecordedLogs();
        assertEq(logs.length, 1);
        assertEq(logs[0].topics[0], RecoveryDelayPolicy.RecoveryCancelled.selector);
    }

    function test_anUnconfiguredSessionReverts() public {
        bytes32 unknown = keccak256("never configured");
        vm.expectRevert(abi.encodeWithSelector(IPolicy.PolicyNotInitialized.selector, unknown, multiplexer, account));
        vm.prank(multiplexer);
        policy.checkAction(unknown, account, validator, 0, addOwner);
    }

    function test_aConfigurationWithDataIsRefused() public {
        vm.expectRevert(RecoveryDelayPolicy.UnexpectedConfiguration.selector);
        vm.prank(multiplexer);
        policy.initializeWithMultiplexer(account, SESSION, abi.encode(uint256(24 hours)));
    }

    function requestAddOwner() internal {
        bytes32[] memory callHashes = hashes();
        vm.prank(account);
        policy.request(callHashes);
    }

    function check(uint256 value) internal returns (uint256) {
        vm.prank(multiplexer);
        return policy.checkAction(SESSION, account, validator, value, addOwner);
    }

    function hashes() internal view returns (bytes32[] memory callHashes) {
        callHashes = new bytes32[](1);
        callHashes[0] = policy.callHash(validator, addOwner);
    }
}
