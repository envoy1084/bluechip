// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {SSTORE2} from "solady/utils/SSTORE2.sol";

/// @notice Configurations stored once by their bytes: each is the code of a data contract at the CREATE2 address its
/// bytes determine, so a renewal with the same configuration, or another account with the same bytes, writes nothing
/// new.
/// @dev The deployer is the calling policy, so only it writes at its addresses, and an address always holds the bytes
/// it was derived from. Deploying is execution-only: bluechip configures sessions in an owner operation, never during
/// ERC-4337 validation, where CREATE2 is banned. Validation only reads, with `EXTCODECOPY` of an address with code.
library ConfigStore {
    /// @notice The data contract holding `data`, deployed now if it doesn't exist yet.
    function store(bytes memory data) internal returns (address pointer) {
        bool stored;
        (pointer, stored) = find(data);
        if (!stored) SSTORE2.writeCounterfactual(data, 0);
    }

    /// @notice Where `data` is (or would be) stored, and whether it already is.
    function find(bytes memory data) internal view returns (address pointer, bool stored) {
        pointer = _clean(SSTORE2.predictCounterfactualAddress(data, 0));
        stored = pointer.code.length != 0;
    }

    /// @notice Stores `data` at `pointer`, where `find` said it goes.
    function write(bytes memory data) internal {
        SSTORE2.writeCounterfactual(data, 0);
    }

    /// @notice The bytes `pointer` holds.
    function load(address pointer) internal view returns (bytes memory) {
        return SSTORE2.read(pointer);
    }

    /// @dev `predictCounterfactualAddress` leaves the upper 96 bits dirty.
    function _clean(address dirty) private pure returns (address clean) {
        assembly ("memory-safe") {
            clean := and(dirty, 0xffffffffffffffffffffffffffffffffffffffff)
        }
    }
}
