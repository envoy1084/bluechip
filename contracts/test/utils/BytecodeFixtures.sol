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
        etch(false);
    }

    /// @dev On a fork: only the contracts the forked block doesn't have yet (Namera's release before it's deployed on
    /// Base), so everything Base already runs stays as it is.
    function installMissing() internal {
        etch(true);
    }

    function etch(bool missingOnly) private {
        string[9] memory fixtures = [
            "entrypoint-0.7@0x0000000071727De22E5E9d8BAf0edAc6f37da032",
            "entrypoint-0.7-sender-creator@0xEFC2c1444eBCC4Db75e7613d20C6a62fF67A167C",
            "kernel-3.3-factory@0x2577507b78c2008Ff367261CB6285d44ba5eF2E9",
            "kernel-3.3-implementation@0xd6CEDDe84be40893d153Be9d467CD6aD37875b28",
            "kernel-ecdsa-validator@0x845ADb2C711129d4f3966735eD98a9F09fC4cE57",
            "namera-smart-session@0x32651a86C9da0C494f6DE9F0A681c5f083f999f4",
            "namera-ecdsa-session-validator@0xd26719b4D7F8E6D9De598A70AE73e864C114ca72",
            "namera-allow-policy@0xd2d2fb17d1893f632cBE0a41c2478029F7Cb1a5c",
            "namera-session-hook@0xC4a0D4dB5F4f51E19F4D164389Dbdd35c9743519"
        ];
        for (uint256 i; i < fixtures.length; ++i) {
            string[] memory nameAndAddress = VM.split(fixtures[i], "@");
            address target = VM.parseAddress(nameAndAddress[1]);
            if (missingOnly && target.code.length > 0) continue;
            VM.etch(target, VM.parseBytes(VM.trim(VM.readFile(string.concat(DIR, fixtures[i], ".hex")))));
            VM.label(target, nameAndAddress[0]);
        }
    }
}
