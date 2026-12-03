// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {Test} from "forge-std/Test.sol";

/// @notice The core's size budgets. EIP-170 allows 24,576 bytes; the guard keeps 4 KB of it free and each module 2 KB,
/// so an audit's fixes fit without another split.
contract SizesTest is Test {
    function test_theGuardFitsItsBudget() public view {
        assertLe(vm.getDeployedCode("TradeGuard.sol:TradeGuard").length, 20_480);
    }

    function test_eachModuleFitsItsBudget() public view {
        assertLe(vm.getDeployedCode("AgentConfigs.sol:AgentConfigs").length, 22_528, "AgentConfigs");
        assertLe(vm.getDeployedCode("Pricing.sol:Pricing").length, 22_528, "Pricing");
        assertLe(vm.getDeployedCode("Catalogs.sol:Catalogs").length, 22_528, "Catalogs");
    }
}
