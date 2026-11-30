// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {IVenue} from "../interfaces/IVenue.sol";
import {CallArgs, Leg} from "../lib/calls/CallArgs.sol";
import {KyberCalls} from "../lib/calls/KyberCalls.sol";

/// @title KyberVenue
/// @notice KyberSwap's `MetaAggregationRouterV2.swap`, read at its outer layer (`KyberCalls`): the route is opaque, so
/// an agent using it needs a rule bounding what it loses across trades.
/// @dev No settings.
contract KyberVenue is IVenue {
    /// @inheritdoc IVenue
    function opaque() external pure returns (bool) {
        return true;
    }

    /// @inheritdoc IVenue
    function validateSettings(address, bytes calldata settings) external pure {
        if (settings.length != 0) revert InvalidSettings();
    }

    /// @inheritdoc IVenue
    function decode(address target, bytes calldata data, address account, bytes calldata)
        external
        pure
        returns (bool ok, Swap memory swap)
    {
        bytes memory call = data;
        if (CallArgs.selector(call) != KyberCalls.SWAP) return (false, swap);
        Leg memory leg;
        (ok, leg) = KyberCalls.swap(call, account);
        if (ok) swap = Swap(leg.tokenIn, leg.tokenOut, leg.amountIn, target);
    }
}
