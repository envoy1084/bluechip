// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {IVenue} from "../../interfaces/IVenue.sol";

/// @notice ERC-20 `approve` calls in a leg's setup: what venues that pull their input with `transferFrom` need.
library ApproveCalls {
    /// @dev `approve(address,uint256)`.
    bytes4 internal constant APPROVE = 0x095ea7b3;
    /// @dev `allowance(address,address)`.
    bytes4 internal constant ALLOWANCE = 0xdd62ed3e;
    /// @dev A selector and two words.
    uint256 internal constant LENGTH = 4 + 2 * 32;

    /// @notice Whether `setup` is one call: an approval of exactly `amount` of `token` to `spender`.
    function onlyExact(IVenue.Call[] calldata setup, address token, address spender, uint256 amount)
        internal
        pure
        returns (bool)
    {
        return setup.length == 1 && isExact(setup[0], token, spender, amount);
    }

    /// @notice Whether `call` approves exactly `amount` of `token` to `spender`, its spender's word clean.
    function isExact(IVenue.Call calldata call, address token, address spender, uint256 amount)
        internal
        pure
        returns (bool)
    {
        bytes calldata data = call.data;
        return call.target == token && data.length == LENGTH && bytes4(data[:4]) == APPROVE
            && uint256(bytes32(data[4:36])) == uint256(uint160(spender)) && uint256(bytes32(data[36:68])) == amount;
    }

    /// @notice Whether `data` is an `approve` call: what the guard checks wherever it appears. Read by its selector, so
    /// bytes after the two words (which a token's decoder ignores) don't make it something else.
    function isApprove(bytes memory data) internal pure returns (bool) {
        if (data.length < LENGTH) return false;
        bytes4 selector;
        assembly ("memory-safe") {
            selector := mload(add(data, 0x20))
        }
        return selector == APPROVE;
    }

    /// @notice The query reading what an `approve` of `data` (an approve call's data) on a token left for its spender,
    /// as `TradeGuard` checks it after the operation.
    function allowanceQuery(bytes memory data, address account) internal pure returns (bytes memory) {
        address spender;
        assembly ("memory-safe") {
            // The word after the selector, cut to an address as the token's ABI decoder reads it.
            spender := and(mload(add(data, 0x24)), 0xffffffffffffffffffffffffffffffffffffffff)
        }
        return abi.encodeWithSelector(ALLOWANCE, account, spender);
    }
}
