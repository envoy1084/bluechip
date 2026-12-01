// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {IVenue} from "../interfaces/IVenue.sol";
import {ApproveCalls} from "../lib/calls/ApproveCalls.sol";
import {CallArgs, Swap} from "../lib/calls/CallArgs.sol";
import {KyberCalls} from "../lib/calls/KyberCalls.sol";

/// @title KyberVenue
/// @notice KyberSwap's `MetaAggregationRouterV2.swap`, read at its outer layer (`KyberCalls`): the route is opaque, so
/// an agent using it needs a rule bounding what it loses across trades.
/// @dev No settings. The setup is one exact approval of the input to the router.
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
    function read(address target, Call[] calldata setup, bytes calldata data, address account, bytes calldata)
        external
        pure
        returns (bool ok, Leg memory leg)
    {
        bytes memory call = data;
        if (CallArgs.selector(call) != KyberCalls.SWAP) return (false, leg);
        Swap memory swap;
        (ok, swap) = KyberCalls.swap(call, account);
        ok = ok && ApproveCalls.onlyExact(setup, swap.tokenIn, target, swap.amountIn);
        if (ok) leg = Leg(swap.tokenIn, swap.tokenOut, swap.amountIn);
    }

    /// @inheritdoc IVenue
    /// @dev The setup is one ERC-20 approval, which the guard checks itself.
    function allowances(address, Call[] calldata, address, bytes calldata) external pure returns (Allowance[] memory) {
        return new Allowance[](0);
    }
}
