// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {UserOpCalls} from "namera/policies/lib/UserOpCalls.sol";

import {TradeGuard} from "../../src/core/TradeGuard.sol";
import {TradeCalls} from "./TradeCalls.sol";

/// @notice Plays the account and `SessionHook` at once, so one call runs an operation's sequence (the guard's
/// `preCheck`, the operation's calls, `postCheck`) in one transaction and measures the guard as an operation pays for
/// it: `preCheck` reads cold, `postCheck` finds warm what the swap touched. Run with `--isolate`.
/// @dev Leaves out the account stack's own costs (validation, `executeUserOp`, the hook's dispatch).
contract GuardRunner {
    /// @notice The guard's gas before and after the calls.
    struct Gas {
        uint256 pre;
        uint256 post;
    }

    function configure(TradeGuard guard, bytes32 id, bytes calldata initData) external returns (uint256 gas) {
        uint256 start = gasleft();
        guard.initializeWithMultiplexer(address(this), id, initData);
        gas = start - gasleft();
    }

    /// @notice Makes `calls` as this account's operation, guarded by session `id` unless `guard` is zero.
    function run(TradeGuard guard, bytes32 id, UserOpCalls.Call[] calldata calls) external returns (Gas memory gas) {
        bool guarded = address(guard) != address(0);
        bytes memory execData = TradeCalls.execute(calls, block.timestamp);
        bytes memory context;

        uint256 g0 = gasleft();
        if (guarded) context = guard.preCheck(id, address(this), execData);
        uint256 g1 = gasleft();
        for (uint256 i = 0; i < calls.length; ++i) {
            (bool ok, bytes memory result) = calls[i].target.call{value: calls[i].value}(calls[i].data);
            if (!ok) {
                assembly ("memory-safe") {
                    revert(add(result, 0x20), mload(result))
                }
            }
        }
        uint256 g2 = gasleft();
        if (guarded) guard.postCheck(id, address(this), context);
        uint256 g3 = gasleft();

        gas = Gas(g0 - g1, g2 - g3);
    }
}
