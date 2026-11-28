// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {Vm} from "forge-std/Vm.sol";

/// @notice Installs the account stack Base runs, at its real addresses: each contract's runtime bytecode read from Base
/// at one block (`test/fixtures/bytecode/manifest.json`), refreshed with `node scripts/bin.ts contracts fixtures`.
/// @dev Etching copies code, not storage: every contract here starts with empty storage, as a fresh deployment does.
/// Kernel's implementation caches its EIP-712 domain for Base's chain id, so tests using it run as chain 8453.
library BytecodeFixtures {
    Vm private constant VM = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));
    string private constant DIR = "test/fixtures/bytecode/";

    function install() internal {
        string[9] memory fixtures = [
            "entrypoint-0.7@0x0000000071727De22E5E9d8BAf0edAc6f37da032",
            "entrypoint-0.7-sender-creator@0xEFC2c1444eBCC4Db75e7613d20C6a62fF67A167C",
            "kernel-3.3-factory@0x2577507b78c2008Ff367261CB6285d44ba5eF2E9",
            "kernel-3.3-implementation@0xd6CEDDe84be40893d153Be9d467CD6aD37875b28",
            "kernel-ecdsa-validator@0x845ADb2C711129d4f3966735eD98a9F09fC4cE57",
            "namera-smart-session@0x26e62071c25F003BA503898e0d716Cd98CEF6e80",
            "namera-ecdsa-session-validator@0xee0a318cE5B01D2867a90fc216890Ab96cA6490F",
            "namera-allow-policy@0xD7FFA7B9537E8E566E0BD261A6E55F36e09D51B4",
            "namera-session-hook@0xC4a0D4dB5F4f51E19F4D164389Dbdd35c9743519"
        ];
        for (uint256 i; i < fixtures.length; ++i) {
            string[] memory nameAndAddress = VM.split(fixtures[i], "@");
            address target = VM.parseAddress(nameAndAddress[1]);
            VM.etch(target, VM.parseBytes(VM.trim(VM.readFile(string.concat(DIR, fixtures[i], ".hex")))));
            VM.label(target, nameAndAddress[0]);
        }
    }
}
