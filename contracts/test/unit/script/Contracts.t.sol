// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {Test} from "forge-std/Test.sol";
import {VmSafe} from "forge-std/Vm.sol";

import {Status} from "../../../script/Status.s.sol";
import {ContractSpec, Contracts} from "../../../script/config/Contracts.sol";
import {AgentConfigs} from "../../../src/core/AgentConfigs.sol";
import {TradeGuard} from "../../../src/core/TradeGuard.sol";
import {RecoveryDelayPolicy} from "../../../src/recovery/RecoveryDelayPolicy.sol";

/// @notice bluechip's contracts go where their label and artifact say, once, the same on every network.
contract ContractsTest is Test {
    function test_eachContractIsDeployedAtItsPredictedAddress() public {
        ContractSpec[] memory specs = Contracts.all();

        for (uint256 i = 0; i < specs.length; ++i) {
            assertEq(Contracts.deploy(specs[i]), Contracts.addressOf(specs[i]), specs[i].label);
        }
        assertEq(
            address(AgentConfigs(Contracts.addressOf(specs[1])).CATALOGS()), Contracts.addressOf(specs[0]), "configs"
        );
        TradeGuard guard = TradeGuard(Contracts.addressOf(specs[3]));
        assertEq(address(guard.CONFIGS()), Contracts.addressOf(specs[1]), "the guard's configurations");
        assertEq(address(guard.PRICING()), Contracts.addressOf(specs[2]), "the guard's prices");
        assertEq(RecoveryDelayPolicy(Contracts.addressOf(specs[8])).MULTIPLEXER(), Contracts.SMART_SESSION);
    }

    function test_aSecondRunDeploysNothing() public {
        ContractSpec[] memory specs = Contracts.all();
        for (uint256 i = 0; i < specs.length; ++i) {
            Contracts.deploy(specs[i]);
        }

        vm.startStateDiffRecording();
        for (uint256 i = 0; i < specs.length; ++i) {
            Contracts.deploy(specs[i]);
        }
        VmSafe.AccountAccess[] memory accesses = vm.stopAndReturnStateDiff();

        for (uint256 i = 0; i < accesses.length; ++i) {
            assertTrue(accesses[i].kind != VmSafe.AccountAccessKind.Create, "no contract created");
        }
    }

    function test_noContractTakesANetworksAddress() public view {
        ContractSpec[] memory specs = Contracts.all();
        bytes32 catalogs = keccak256(abi.encode(Contracts.addressOf(specs[0])));
        bytes32 modules =
            keccak256(abi.encode(Contracts.addressOf(specs[1]), Contracts.addressOf(specs[2]), Contracts.SESSION_HOOK));
        bytes32 smartSessions = keccak256(abi.encode(Contracts.SMART_SESSION));
        for (uint256 i = 0; i < specs.length; ++i) {
            bytes32 args = keccak256(specs[i].args);
            bool known = args == catalogs || args == modules || args == smartSessions;
            assertTrue(specs[i].args.length == 0 || known, specs[i].label);
        }
    }

    function test_predictWritesBasesAddresses() public {
        new Status().predict();

        string memory json = vm.readFile("out/predicted/8453.json");
        ContractSpec[] memory specs = Contracts.all();
        for (uint256 i = 0; i < specs.length; ++i) {
            assertEq(
                vm.parseJsonAddress(json, string.concat(".['", specs[i].label, "'].address")),
                Contracts.addressOf(specs[i]),
                specs[i].label
            );
        }
    }
}
