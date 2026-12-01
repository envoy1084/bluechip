// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {Test} from "forge-std/Test.sol";

import {Preflight} from "../../../script/lib/Preflight.sol";
import {BytecodeFixtures} from "../../utils/BytecodeFixtures.sol";

/// @notice The pre-flight checks the Namera release bluechip's sessions and `RecoveryDelayPolicy` trust: every Namera
/// contract it looks for is where Base's account stack (the bytecode fixtures, Namera rc.1) puts it. The fixtures hold
/// no WebAuthn validator, so it isn't looked for here.
contract PreflightTest is Test {
    function test_itChecksNamerasSessionContractsWhereTheAccountStackIs() public {
        BytecodeFixtures.install();
        address[4] memory checked = [
            Preflight.SMART_SESSION, Preflight.SESSION_HOOK, Preflight.ECDSA_SESSION_VALIDATOR, Preflight.ALLOW_POLICY
        ];
        for (uint256 i; i < checked.length; ++i) {
            assertGt(checked[i].code.length, 0, vm.toString(checked[i]));
        }
    }
}
