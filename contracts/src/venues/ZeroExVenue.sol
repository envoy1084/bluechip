// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {IVenue} from "../interfaces/IVenue.sol";
import {CallArgs, Leg} from "../lib/calls/CallArgs.sol";
import {ZeroExCalls} from "../lib/calls/ZeroExCalls.sol";

/// @title ZeroExVenue
/// @notice 0x's `AllowanceHolder.exec` handing the tokens to one Settler's `execute`, read at the outer layer
/// (`ZeroExCalls`): the Settler's actions are opaque, so an agent using it needs a rule bounding what it loses across
/// trades.
/// @dev Settings: the Settler's address (20 bytes); the target is the `AllowanceHolder`, which the account approves.
contract ZeroExVenue is IVenue {
    /// @inheritdoc IVenue
    function opaque() external pure returns (bool) {
        return true;
    }

    /// @inheritdoc IVenue
    function validateSettings(address, bytes calldata settings) external pure {
        // Twenty bytes, an address (checked just here).
        // forge-lint: disable-next-line(unsafe-typecast)
        if (settings.length != 20 || address(bytes20(settings)) == address(0)) revert InvalidSettings();
    }

    /// @inheritdoc IVenue
    function decode(address target, bytes calldata data, address account, bytes calldata settings)
        external
        pure
        returns (bool ok, Swap memory swap)
    {
        bytes memory call = data;
        if (CallArgs.selector(call) != ZeroExCalls.EXEC) return (false, swap);
        Leg memory leg;
        // The settings are the Settler's 20 bytes (checked at publish).
        // forge-lint: disable-next-line(unsafe-typecast)
        (ok, leg) = ZeroExCalls.exec(call, account, address(bytes20(settings)));
        if (ok) swap = Swap(leg.tokenIn, leg.tokenOut, leg.amountIn, target);
    }
}
