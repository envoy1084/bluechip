// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {Test} from "forge-std/Test.sol";

import {Outcome} from "../../../src/interfaces/types/Outcome.sol";
import {StandardRules} from "../../../src/rules/StandardRules.sol";
import {Rules} from "../../utils/Rules.sol";

/// @notice An earlier release's rules answering past a ledger's 128 bits, as a hostile one could.
contract HostileRules {
    function slippageLedger(address, bytes32, address) external view returns (uint256, uint256) {
        return (1 << 128, block.timestamp);
    }

    function unitsMoved(address, bytes32, address, address, uint256) external pure returns (uint256) {
        return 1 << 128;
    }
}

/// @notice `StandardRules.carry`: a later release's rules take the slippage ledger as it has decayed by now.
contract StandardRulesCarryTest is Test {
    uint256 internal constant NOW = 1_796_040_000;
    bytes32 internal constant KEY = keccak256("agent");

    StandardRules internal earlier = new StandardRules();
    StandardRules internal later = new StandardRules();
    address internal account = makeAddr("account");
    address internal laterGuard = makeAddr("later guard");
    bytes internal rules = Rules.slippageBudget(1000e18, 7 days);

    function setUp() public {
        vm.warp(NOW);
        Outcome memory lossy;
        (lossy.priced, lossy.lost, lossy.time) = (true, 70e18, NOW);
        earlier.check(KEY, account, rules, lossy);
    }

    function test_theSlippageLedgerCarriesAsItHasDecayed() public {
        vm.warp(NOW + 1 days);

        vm.prank(laterGuard);
        later.carry(KEY, account, rules, address(earlier), address(this), KEY, new address[](0));

        (uint256 used, uint256 updatedAt) = later.slippageLedger(laterGuard, KEY, account);
        assertEq(abi.encode(used, updatedAt), abi.encode(60e18, NOW + 1 days));
    }

    function test_aLedgerPastItsWindowCarriesNothing() public {
        vm.warp(NOW + 7 days);

        vm.prank(laterGuard);
        later.carry(KEY, account, rules, address(earlier), address(this), KEY, new address[](0));

        (uint256 used, uint256 updatedAt) = later.slippageLedger(laterGuard, KEY, account);
        assertEq(abi.encode(used, updatedAt), abi.encode(0, 0));
    }

    function test_rulesWithoutABudgetCarryNoSlippage() public {
        vm.prank(laterGuard);
        later.carry(KEY, account, Rules.fairPrice(100, 50), address(earlier), address(this), KEY, new address[](0));

        (uint256 used,) = later.slippageLedger(laterGuard, KEY, account);
        assertEq(used, 0);
    }

    function test_aSlippageLedgerPast128BitsCountsAsTheMost() public {
        address hostile = address(new HostileRules());

        vm.prank(laterGuard);
        later.carry(KEY, account, rules, hostile, address(this), KEY, new address[](0));

        (uint256 used,) = later.slippageLedger(laterGuard, KEY, account);
        assertEq(used, type(uint128).max);
    }

    function test_aUnitLedgerPast128BitsCountsAsTheMost() public {
        address[] memory tokens = new address[](1);
        tokens[0] = makeAddr("stock");
        uint128[] memory limits = new uint128[](1);
        limits[0] = 10e8;
        address hostile = address(new HostileRules());

        vm.prank(laterGuard);
        later.carry(KEY, account, Rules.unitLimits(limits, limits), hostile, address(this), KEY, tokens);

        assertEq(later.unitsMoved(laterGuard, KEY, tokens[0], account, NOW / 1 days), type(uint128).max);
    }
}
