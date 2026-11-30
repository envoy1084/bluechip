// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {Test} from "forge-std/Test.sol";
import {VmSafe} from "forge-std/Vm.sol";

import {Status} from "../../../script/Status.s.sol";
import {ContractSpec, Contracts} from "../../../script/config/Contracts.sol";
import {RecoveryDelayPolicy} from "../../../src/RecoveryDelayPolicy.sol";
import {TradeGuard} from "../../../src/TradeGuard.sol";

/// @notice bluechip's contracts go where their label and artifact say, once, the same on every network.
contract ContractsTest is Test {
    function test_eachContractIsDeployedAtItsPredictedAddress() public {
        ContractSpec[] memory specs = Contracts.all();

        for (uint256 i = 0; i < specs.length; ++i) {
            assertEq(Contracts.deploy(specs[i]), Contracts.addressOf(specs[i]), specs[i].label);
        }
        assertEq(TradeGuard(Contracts.addressOf(specs[0])).DAY(), 1 days, "the guard");
        assertEq(RecoveryDelayPolicy(Contracts.addressOf(specs[5])).MULTIPLEXER(), Contracts.SMART_SESSION);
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

    function test_noContractTakesANetworksAddress() public pure {
        ContractSpec[] memory specs = Contracts.all();
        for (uint256 i = 0; i < specs.length; ++i) {
            bool smartSessionsOnly = keccak256(specs[i].args) == keccak256(abi.encode(Contracts.SMART_SESSION));
            assertTrue(specs[i].args.length == 0 || smartSessionsOnly, specs[i].label);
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
