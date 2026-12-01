// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {UserOpCalls} from "namera/policies/lib/UserOpCalls.sol";

import {TestPermit2} from "./LegStandIns.sol";
import {TradeCalls} from "./TradeCalls.sol";

/// @notice The setup calls a random leg is built from, for fuzzing what the guard lets a setup do: the ones a Permit2
/// buy needs, and ones that would hand the input or another token to a stranger (over-approving, approving or
/// transferring to them, allowing them on Permit2, touching another of the agent's assets, calling them).
library SetupCalls {
    /// @notice How many calls `pick` chooses from.
    uint256 internal constant KINDS = 10;

    /// @notice What the calls name: the leg's input and its cost, another of the agent's assets, a token that isn't
    /// the agent's, Permit2, the router and a stranger.
    struct Parts {
        address input;
        uint256 cost;
        address otherAsset;
        address foreignToken;
        address permit2;
        address router;
        address stranger;
        uint48 expiry;
    }

    /// @notice The `choice`th kind of setup call (modulo `KINDS`).
    function pick(uint256 choice, Parts memory parts) internal pure returns (UserOpCalls.Call memory) {
        uint256 kind = choice % KINDS;
        if (kind == 0) return TradeCalls.approve(parts.input, parts.permit2, parts.cost);
        if (kind == 1) return _permit(parts, parts.input, parts.router);
        if (kind == 2) return TradeCalls.approve(parts.input, parts.permit2, parts.cost + 1);
        if (kind == 3) return TradeCalls.approve(parts.input, parts.stranger, parts.cost);
        if (kind == 4) return _transfer(parts.input, parts.stranger, 1);
        if (kind == 5) return TradeCalls.approve(parts.otherAsset, parts.permit2, 1);
        if (kind == 6) return _transfer(parts.otherAsset, parts.stranger, 1);
        if (kind == 7) return _permit(parts, parts.input, parts.stranger);
        if (kind == 8) return TradeCalls.approve(parts.foreignToken, parts.stranger, 1);
        return UserOpCalls.Call(parts.stranger, 0, hex"deadbeef");
    }

    function _permit(Parts memory parts, address token, address spender)
        private
        pure
        returns (UserOpCalls.Call memory)
    {
        // The amounts fuzzed fit Permit2's 160 bits.
        // forge-lint: disable-next-line(unsafe-typecast)
        bytes memory data = abi.encodeCall(TestPermit2.approve, (token, spender, uint160(parts.cost), parts.expiry));
        return UserOpCalls.Call(parts.permit2, 0, data);
    }

    function _transfer(address token, address to, uint256 amount) private pure returns (UserOpCalls.Call memory) {
        return UserOpCalls.Call(token, 0, abi.encodeWithSignature("transfer(address,uint256)", to, amount));
    }
}
