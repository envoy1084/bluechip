// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {Test} from "forge-std/Test.sol";
import {VmSafe} from "forge-std/Vm.sol";

import {Status} from "../../../script/Status.s.sol";
import {ContractSpec, Contracts} from "../../../script/config/Contracts.sol";
import {TradeGuard} from "../../../src/TradeGuard.sol";
import {TradePolicy} from "../../../src/TradePolicy.sol";

/// @notice bluechip's contracts go where their label, artifact and network's arguments say, once.
contract ContractsTest is Test {
    function test_eachContractIsDeployedAtItsPredictedAddressOverTheNetworksArguments() public {
        ContractSpec[] memory specs = Contracts.all(Contracts.base());

        for (uint256 i = 0; i < specs.length; ++i) {
            assertEq(Contracts.deploy(specs[i]), Contracts.addressOf(specs[i]), specs[i].label);
        }
        assertEq(TradePolicy(Contracts.addressOf(specs[0])).USDC(), Contracts.BASE_USDC);
        assertEq(TradeGuard(Contracts.addressOf(specs[1])).SEQUENCER_FEED(), Contracts.BASE_SEQUENCER_FEED);
    }

    function test_aSecondRunDeploysNothing() public {
        ContractSpec[] memory specs = Contracts.all(Contracts.base());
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

    function test_anotherNetworksArgumentsGiveAnotherAddress() public {
        ContractSpec memory onBase = Contracts.all(Contracts.base())[0];
        ContractSpec memory elsewhere = Contracts.all(Contracts.base())[0];
        elsewhere.args = abi.encode(makeAddr("another usdc"));

        assertTrue(Contracts.addressOf(onBase) != Contracts.addressOf(elsewhere));
    }

    function test_predictWritesBasesAddresses() public {
        new Status().predict();

        string memory json = vm.readFile("out/predicted/8453.json");
        ContractSpec[] memory specs = Contracts.all(Contracts.base());
        for (uint256 i = 0; i < specs.length; ++i) {
            assertEq(
                vm.parseJsonAddress(json, string.concat(".['", specs[i].label, "'].address")),
                Contracts.addressOf(specs[i]),
                specs[i].label
            );
        }
    }
}
