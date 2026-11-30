// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {IVenue} from "../interfaces/IVenue.sol";
import {CallArgs, Leg} from "../lib/calls/CallArgs.sol";
import {SlipstreamCalls} from "../lib/calls/SlipstreamCalls.sol";

/// @title SlipstreamVenue
/// @notice An Aerodrome Slipstream router (and any router with its `exactInputSingle` and `exactInput`): a swap in one
/// listed pool, or along a path of up to three listed pools, paying the account and asking a minimum out. Every pool
/// is read from the calldata, so its routes are never opaque.
/// @dev Settings: the shapes allowed (1 byte: `SINGLE`, `PATH` or both), then the pools, 16 bytes each
/// (`SlipstreamCalls.poolKey`), at most `MAX_POOLS`, none twice.
contract SlipstreamVenue is IVenue {
    uint8 public constant SINGLE = 1;
    uint8 public constant PATH = 2;
    uint256 public constant MAX_POOLS = 128;

    /// @inheritdoc IVenue
    function opaque() external pure returns (bool) {
        return false;
    }

    /// @inheritdoc IVenue
    function validateSettings(address, bytes calldata settings) external pure {
        if (settings.length < 17 || (settings.length - 1) % 16 != 0) revert InvalidSettings();
        uint8 shapes = uint8(settings[0]);
        if (shapes == 0 || shapes & ~(SINGLE | PATH) != 0) revert InvalidSettings();
        uint256 count = (settings.length - 1) / 16;
        if (count > MAX_POOLS) revert InvalidSettings();
        for (uint256 i; i < count; ++i) {
            bytes16 key = bytes16(settings[1 + 16 * i:17 + 16 * i]);
            if (key == bytes16(0)) revert InvalidSettings();
            for (uint256 j; j < i; ++j) {
                if (bytes16(settings[1 + 16 * j:17 + 16 * j]) == key) revert InvalidSettings();
            }
        }
    }

    /// @inheritdoc IVenue
    function decode(address target, bytes calldata data, address account, bytes calldata settings)
        external
        pure
        returns (bool ok, Swap memory swap)
    {
        uint8 shapes = uint8(settings[0]);
        bytes memory pools = settings[1:];
        bytes memory call = data;
        bytes4 selector = CallArgs.selector(call);

        Leg memory leg;
        if (selector == SlipstreamCalls.EXACT_INPUT_SINGLE && shapes & SINGLE != 0) {
            (ok, leg) = SlipstreamCalls.single(call, account, pools);
        } else if (selector == SlipstreamCalls.EXACT_INPUT && shapes & PATH != 0) {
            (ok, leg) = SlipstreamCalls.path(call, account, pools);
        }
        if (ok) swap = Swap(leg.tokenIn, leg.tokenOut, leg.amountIn, target);
    }

    /// @notice A pool's key, as the settings list it.
    function poolKey(address tokenA, address tokenB, int24 tickSpacing) external pure returns (bytes16) {
        return bytes16(SlipstreamCalls.poolKey(tokenA, tokenB, tickSpacing));
    }
}
