// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {SafeTransferLib} from "solady/utils/SafeTransferLib.sol";

/// @title PaperAllowanceHolder
/// @notice Paper's 0x `AllowanceHolder`, called exactly like 0x's (`exec(operator, token, amount, target, data)`), so
/// `ZeroExCalls` reads it as it reads 0x. The account approves it; `exec` lets `operator` take up to `amount` of
/// `token` from the caller for this call only, then calls `target` with `data` and the caller's address appended (as
/// 0x's does, for the Settler to know whose tokens it takes).
/// @dev The allowance lives in transient storage, keyed by operator, owner and token, and is cleared when `exec`
/// returns.
contract PaperAllowanceHolder {
    /// @notice The operator asked for more than `exec` allowed it, or no `exec` is running for it.
    error AllowanceExceeded();
    /// @notice `exec` is already running: paper's holder isn't reentrant.
    error Reentrant();
    /// @notice Paper's trades take no ETH, and the target must be a contract: a call to an address without code would
    /// succeed doing nothing.
    error Unsupported();

    bytes32 internal constant RUNNING_SLOT = keccak256("bluechip.paper-allowance-holder.running");

    /// @notice Lets `operator` take up to `amount` of the caller's `token` while it calls `target` with `data`.
    /// @dev `target` must have code, which address zero hasn't.
    // forge-lint: disable-next-line(missing-zero-check)
    function exec(address operator, address token, uint256 amount, address payable target, bytes calldata data)
        external
        payable
        returns (bytes memory result)
    {
        if (msg.value != 0 || target.code.length == 0) revert Unsupported();
        bytes32 running = RUNNING_SLOT;
        bytes32 slot = _slot(operator, msg.sender, token);
        bool busy;
        assembly ("memory-safe") {
            busy := tload(running)
        }
        if (busy) revert Reentrant();
        assembly ("memory-safe") {
            tstore(running, 1)
            tstore(slot, amount)
        }

        bool ok;
        (ok, result) = target.call(abi.encodePacked(data, msg.sender));
        if (!ok) {
            assembly ("memory-safe") {
                revert(add(result, 0x20), mload(result))
            }
        }

        assembly ("memory-safe") {
            tstore(slot, 0)
            tstore(running, 0)
        }
    }

    /// @notice Moves `amount` of `owner`'s `token` to `recipient`, within what the running `exec` allowed the caller.
    function transferFrom(address token, address owner, address recipient, uint256 amount) external returns (bool) {
        bytes32 slot = _slot(msg.sender, owner, token);
        uint256 allowed;
        assembly ("memory-safe") {
            allowed := tload(slot)
        }
        if (amount > allowed) revert AllowanceExceeded();
        assembly ("memory-safe") {
            tstore(slot, sub(allowed, amount))
        }

        // `owner`'s own `exec` allowed the caller this amount, for this call only: that is the authorisation.
        // forge-lint: disable-next-line(arbitrary-send-erc20)
        SafeTransferLib.safeTransferFrom(token, owner, recipient, amount);
        return true;
    }

    function _slot(address operator, address owner, address token) internal pure returns (bytes32) {
        return keccak256(abi.encode(operator, owner, token, RUNNING_SLOT));
    }
}
