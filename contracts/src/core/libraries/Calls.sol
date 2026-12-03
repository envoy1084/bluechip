// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {UserOpCalls} from "namera/policies/lib/UserOpCalls.sol";

import {IPriceSource} from "../../interfaces/IPriceSource.sol";
import {AgentAssets} from "./AgentAssets.sol";
import {Catalog} from "./Catalog.sol";

/// @notice An agent operation's calls around its legs: the price updates it may start with and the fee it may end
/// with.
library Calls {
    /// @dev ERC-20 `transfer(address,uint256)`: the fee call's selector.
    bytes4 internal constant TRANSFER = 0xa9059cbb;

    /// @notice The fee the operation pays, when its last call pays it: no value, exactly `cash.transfer(recipient,
    /// amount)` to the catalog's fee recipient (never the account), in a batch whose failing calls revert it (ERC-7579's
    /// default exec type: a `try` batch could skip the transfer and still have it added back). That call is cut from
    /// `calls`, so the legs are read without it; with no leg before it, nothing is left and the operation fails. 0,
    /// and `calls` as they were, otherwise: a transfer anywhere else is a setup call to cash, which fails validation.
    function takeFee(
        UserOpCalls.Call[] memory calls,
        Catalog.Header memory header,
        bytes calldata callData,
        address account
    ) internal pure returns (uint256 fee) {
        uint256 count = calls.length;
        address recipient = header.feeRecipient;
        if (count == 0 || recipient == address(0) || recipient == account) return 0;
        UserOpCalls.Call memory last = calls[count - 1];
        bytes memory data = last.data;
        if (last.target != header.cash.token || last.value != 0 || data.length != 68 || selector(data) != TRANSFER) {
            return 0;
        }
        uint256 to;
        assembly ("memory-safe") {
            to := mload(add(data, 0x24))
            fee := mload(add(data, 0x44))
        }
        if (to != uint256(uint160(recipient)) || !revertsOnFailure(callData)) return 0;
        assembly ("memory-safe") {
            mstore(calls, sub(count, 1))
        }
    }

    /// @notice Whether `callData` is an ERC-7579 `execute` (inside Kernel's `executeUserOp` or not) in the default exec
    /// type, where a failing call reverts the whole operation: the mode's second byte is 0.
    function revertsOnFailure(bytes calldata callData) internal pure returns (bool) {
        if (callData.length >= 4 && bytes4(callData[:4]) == UserOpCalls.EXECUTE_USER_OP) callData = callData[4:];
        return callData.length >= 36 && bytes4(callData[:4]) == UserOpCalls.EXECUTE && callData[5] == 0x00;
    }

    /// @notice How many of the operation's first calls are price updates: where its legs start.
    function updates(UserOpCalls.Call[] memory calls, AgentAssets.Assets memory assets, Catalog.Header memory header)
        internal
        pure
        returns (uint256 start)
    {
        address cashSource = header.cash.kind == Catalog.SOURCE ? header.cash.source : address(0);
        while (start < calls.length && _isUpdate(calls[start], assets, cashSource)) ++start;
    }

    /// @notice The most price updates an operation may start with: one per price the agent reads, each asset's and
    /// cash's when a source prices it.
    function updatable(AgentAssets.Assets memory assets, Catalog.Header memory header) internal pure returns (uint256) {
        return header.cash.kind == Catalog.SOURCE ? assets.count + 1 : assets.count;
    }

    function selector(bytes memory data) internal pure returns (bytes4 value) {
        assembly ("memory-safe") {
            value := mload(add(data, 0x20))
        }
    }

    /// @dev A price update: no value, `IPriceSource.update`, to the source of cash's price or of one of the agent's
    /// sourced assets.
    function _isUpdate(UserOpCalls.Call memory call, AgentAssets.Assets memory assets, address cashSource)
        private
        pure
        returns (bool)
    {
        if (call.value != 0 || call.data.length < 4 || selector(call.data) != IPriceSource.update.selector) {
            return false;
        }
        if (cashSource != address(0) && call.target == cashSource) return true;
        for (uint256 i; i < assets.count; ++i) {
            uint256 entryAt = AgentAssets.entryOf(assets, i);
            if (
                Catalog.kindAt(assets.table, entryAt) == Catalog.SOURCE
                    && Catalog.sourceAt(assets.table, entryAt) == call.target
            ) {
                return true;
            }
        }
        return false;
    }
}
