// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

/// @notice What one swap call moves out of the account and into it: the input token and amount, and the output token.
/// Decoders return it only for a call they accept.
struct Swap {
    address tokenIn;
    uint256 amountIn;
    address tokenOut;
}

/// @notice Reads ABI-encoded call arguments from a call's data (selector first) by position, failing instead of
/// reverting on anything out of bounds or malformed: a call the policy can't read is a call it refuses.
/// @dev Offsets are followed as the ABI decoder of the called contract follows them, so the values read are the values
/// it will act on; values the decoder would refuse (dirty addresses, out-of-range `int24`) are refused here too.
library CallArgs {
    /// @notice The 32-byte word starting at byte `position` of `data`.
    function word(bytes memory data, uint256 position) internal pure returns (bool ok, uint256 value) {
        if (position > data.length || data.length - position < 32) return (false, 0);
        assembly ("memory-safe") {
            value := mload(add(add(data, 0x20), position))
        }
        return (true, value);
    }

    /// @notice The address in the word at byte `position`, refusing a word with its upper 96 bits set.
    function addr(bytes memory data, uint256 position) internal pure returns (bool ok, address value) {
        uint256 raw;
        (ok, raw) = word(data, position);
        if (!ok || raw >> 160 != 0) return (false, address(0));
        // Its upper 96 bits are 0.
        // forge-lint: disable-next-line(unsafe-typecast)
        return (true, address(uint160(raw)));
    }

    /// @notice The `int24` in the word at byte `position`, refusing a word that isn't one sign-extended.
    function int24At(bytes memory data, uint256 position) internal pure returns (bool ok, int24 value) {
        uint256 raw;
        (ok, raw) = word(data, position);
        // forge-lint: disable-next-line(unsafe-typecast)
        value = int24(int256(raw));
        // forge-lint: disable-next-line(unsafe-typecast)
        if (!ok || uint256(int256(value)) != raw) return (false, 0);
        return (true, value);
    }

    /// @notice Where the dynamic value pointed to by the head word at byte `position` starts, in `data`: `base` (where its
    /// enclosing tuple's head starts) plus the offset, which must be in bounds.
    function tail(bytes memory data, uint256 base, uint256 position) internal pure returns (bool ok, uint256 start) {
        uint256 offset;
        (ok, offset) = word(data, position);
        if (!ok || offset > data.length || base > data.length - offset) return (false, 0);
        return (true, base + offset);
    }

    /// @notice The length word of the dynamic value at byte `start`, and that its bytes (`length × unit`) fit in `data`.
    function lengthAt(bytes memory data, uint256 start, uint256 unit) internal pure returns (bool ok, uint256 length) {
        (ok, length) = word(data, start);
        if (!ok || length > data.length) return (false, 0);
        uint256 size = length * unit;
        if (data.length - start - 32 < size) return (false, 0);
        return (true, length);
    }

    /// @notice The 4-byte selector of `data`, or 0 for data shorter than one.
    function selector(bytes memory data) internal pure returns (bytes4 value) {
        if (data.length < 4) return 0;
        assembly ("memory-safe") {
            value := mload(add(data, 0x20))
        }
    }
}
