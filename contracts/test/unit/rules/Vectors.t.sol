// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {Test} from "forge-std/Test.sol";

import {Judge} from "../../../src/core/libraries/Judge.sol";
import {GuardPipeline} from "../../utils/GuardPipeline.sol";

/// @notice bluechip's agent-rule vectors (`test/vectors.json`, frozen): each operation passes `Judge` and the rules, or
/// reverts with the recorded error. One error was renamed since they were written: a stock the agent may not trade
/// (`NotAllowedStock`, now `Judge.NotTradable`). One answer changed with its rule: "a stale price on another holding"
/// passes, since a held asset the operation doesn't move is valued at its last price whatever its age (a holding with
/// no price still refuses).
contract VectorsTest is Test {
    bytes4 internal constant NOT_ALLOWED_STOCK = 0xe3954faf;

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
                bytes4 selector = bytes4(reason) == Judge.NotTradable.selector ? NOT_ALLOWED_STOCK : bytes4(reason);
                assertEq(selector, bytes4(expected), name);
            }
        }
    }
}
