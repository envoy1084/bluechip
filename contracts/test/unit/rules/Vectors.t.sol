// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {Test} from "forge-std/Test.sol";

import {GuardPipeline} from "../../utils/GuardPipeline.sol";

/// @notice bluechip's agent-rule vectors (`test/vectors.json`, a fixture shared with the TypeScript `TradeMath`): each
/// operation passes `Outcome` and the rules, or reverts with the recorded error.
contract VectorsTest is Test {
    GuardPipeline internal pipeline = new GuardPipeline();

    function test_everyGuardVectorGivesItsRecordedAnswer() public view {
        string memory json = vm.readFile("test/vectors.json");
        uint256 count = 0;
        while (vm.keyExistsJson(json, string.concat(".guard[", vm.toString(count), "]"))) ++count;
        assertEq(count, 69, "every vector read");

        for (uint256 i = 0; i < count; ++i) {
            string memory path = string.concat(".guard[", vm.toString(i), "]");
            string memory name = vm.parseJsonString(json, string.concat(path, ".name"));
            bytes memory input = vm.parseJsonBytes(json, string.concat(path, ".input"));
            bytes memory expected = vm.parseJsonBytes(json, string.concat(path, ".error"));

            try pipeline.checkEncoded(input) {
                assertEq(expected.length, 0, string.concat(name, ": passed, but should revert"));
            } catch (bytes memory reason) {
                assertEq(expected.length, 4, string.concat(name, ": reverted, but should pass"));
                assertEq(bytes4(reason), bytes4(expected), name);
            }
        }
    }
}
