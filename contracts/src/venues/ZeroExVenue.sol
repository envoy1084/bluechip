// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {ApproveCalls} from "../core/libraries/ApproveCalls.sol";
import {IERC165} from "../interfaces/IERC165.sol";
import {IVenue} from "../interfaces/IVenue.sol";
import {CallArgs, Swap} from "./calls/CallArgs.sol";
import {ZeroExCalls} from "./calls/ZeroExCalls.sol";

/// @title ZeroExVenue
/// @notice 0x's `AllowanceHolder.exec` handing the tokens to one Settler's `execute`, read at the outer layer
/// (`ZeroExCalls`): the Settler's actions are opaque, so an agent using it needs a rule bounding what it loses across
/// trades.
/// @dev Settings: the Settler's address (20 bytes); the target is the `AllowanceHolder`, which the setup approves for exactly the input.
contract ZeroExVenue is IVenue {
    /// @inheritdoc IERC165
    function supportsInterface(bytes4 interfaceId) external pure returns (bool) {
        return interfaceId == type(IVenue).interfaceId || interfaceId == type(IERC165).interfaceId;
    }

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
    function read(address target, Call[] calldata setup, bytes calldata data, address account, bytes calldata settings)
        external
        pure
        returns (bool ok, Leg memory leg)
    {
        bytes memory call = data;
        if (CallArgs.selector(call) != ZeroExCalls.EXEC) return (false, leg);
        Swap memory swap;
        // The settings are the Settler's 20 bytes (checked at publish).
        // forge-lint: disable-next-line(unsafe-typecast)
        (ok, swap) = ZeroExCalls.exec(call, account, address(bytes20(settings)));
        ok = ok && ApproveCalls.onlyExact(setup, swap.tokenIn, target, swap.amountIn);
        if (ok) leg = Leg(swap.tokenIn, swap.tokenOut, swap.amountIn);
    }

    /// @inheritdoc IVenue
    /// @dev The setup is one ERC-20 approval, which the guard checks itself.
    function allowances(address, Call[] calldata, address, bytes calldata) external pure returns (Allowance[] memory) {
        return new Allowance[](0);
    }
}
