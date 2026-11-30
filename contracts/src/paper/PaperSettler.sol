// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {SafeTransferLib} from "solady/utils/SafeTransferLib.sol";

import {PaperAllowanceHolder} from "./PaperAllowanceHolder.sol";
import {PaperFactory} from "./PaperFactory.sol";
import {PaperPaths} from "./PaperPaths.sol";

/// @title PaperSettler
/// @notice Paper's 0x Settler, called exactly like 0x's `execute(slippage, actions, zid)` through
/// `PaperAllowanceHolder`, so `ZeroExCalls` reads it as it reads 0x, and opaque to validation in the same way. Its
/// actions are the legs bluechip's route planner chose, each `abi.encode(PaperPaths.Leg)`: it takes each leg's input
/// from the taker through the holder, runs the legs, then pays `slippage.recipient` all of `slippage.buyToken` it
/// received, at least `slippage.minAmountOut`.
/// @dev Only through `PaperAllowanceHolder`, which appends the taker's address to the call. Settlements without
/// slippage terms (0x's routes that pay the taker directly) have no paper counterpart: validation refuses them.
contract PaperSettler {
    /// @notice 0x's `AllowedSlippage`.
    struct AllowedSlippage {
        address recipient;
        address buyToken;
        uint256 minAmountOut;
    }

    PaperFactory internal immutable FACTORY;
    PaperAllowanceHolder internal immutable HOLDER;

    /// @notice 0x's own: less than the minimum of `token` arrived.
    error TooMuchSlippage(address token, uint256 expected, uint256 actual);
    /// @notice Called other than through the holder, without slippage terms, or with a leg ending elsewhere than
    /// `buyToken`.
    error Unsupported();

    // forge-lint: disable-next-line(missing-zero-check)
    constructor(PaperFactory factory_, PaperAllowanceHolder holder) {
        FACTORY = factory_;
        HOLDER = holder;
    }

    /// @notice Runs `actions` for the taker `PaperAllowanceHolder` names, and pays `slippage.recipient`.
    function execute(AllowedSlippage calldata slippage, bytes[] calldata actions, bytes32)
        external
        payable
        returns (bool)
    {
        if (msg.sender != address(HOLDER) || msg.value != 0 || slippage.recipient == address(0)) {
            revert Unsupported();
        }
        // The holder appends the taker after `execute`'s arguments.
        address taker = address(bytes20(msg.data[msg.data.length - 20:]));

        uint256 received = 0;
        for (uint256 i = 0; i < actions.length; ++i) {
            PaperPaths.Leg memory leg = abi.decode(actions[i], (PaperPaths.Leg));
            if (PaperPaths.tokenOut(leg.path) != slippage.buyToken) revert Unsupported();

            (address first, address tokenIn) = PaperPaths.pool(FACTORY, leg.path, 0);
            if (!HOLDER.transferFrom(tokenIn, taker, first, leg.amountIn)) revert Unsupported();
            received += PaperPaths.run(FACTORY, leg.path, address(this));
        }

        if (received < slippage.minAmountOut) {
            revert TooMuchSlippage(slippage.buyToken, slippage.minAmountOut, received);
        }
        SafeTransferLib.safeTransfer(slippage.buyToken, slippage.recipient, received);
        return true;
    }
}
