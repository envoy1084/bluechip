// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.30;

import {ISwapRouter, SlipstreamLegs} from "./SlipstreamLegs.sol";

interface IERC20Settler {
    function transfer(address to, uint256 amount) external returns (bool);
}

interface IAllowanceHolder {
    function transferFrom(address token, address owner, address recipient, uint256 amount) external returns (bool);
}

/// @notice The devnet's 0x Settler, at the Settler address the deployment lists: called exactly like 0x's
/// `execute(slippage, actions, zid)` through the allowance holder at 0x's address (paper's `PaperAllowanceHolder`
/// code, which appends the taker), so `TradePolicy` reads it as 0x. Each action is `abi.encode(SlipstreamLegs.Leg)`,
/// swapped over the devnet's pools.
contract SlipstreamSettler {
    struct AllowedSlippage {
        address recipient;
        address buyToken;
        uint256 minAmountOut;
    }

    ISwapRouter internal immutable ROUTER;
    IAllowanceHolder internal immutable HOLDER;

    /// @notice 0x's own: less than the minimum of `token` arrived.
    error TooMuchSlippage(address token, uint256 expected, uint256 actual);
    error Unsupported();

    constructor(ISwapRouter router, IAllowanceHolder holder) {
        ROUTER = router;
        HOLDER = holder;
    }

    function execute(AllowedSlippage calldata slippage, bytes[] calldata actions, bytes32) external returns (bool) {
        if (msg.sender != address(HOLDER) || slippage.recipient == address(0)) revert Unsupported();
        // The holder appends the taker after `execute`'s arguments.
        address taker = address(bytes20(msg.data[msg.data.length - 20:]));

        uint256 received = 0;
        for (uint256 i = 0; i < actions.length; ++i) {
            SlipstreamLegs.Leg memory leg = abi.decode(actions[i], (SlipstreamLegs.Leg));
            if (SlipstreamLegs.tokenOut(leg.path) != slippage.buyToken) revert Unsupported();
            if (!HOLDER.transferFrom(SlipstreamLegs.tokenIn(leg.path), taker, address(this), leg.amountIn)) {
                revert Unsupported();
            }
            received += SlipstreamLegs.run(ROUTER, leg);
        }

        if (received < slippage.minAmountOut) {
            revert TooMuchSlippage(slippage.buyToken, slippage.minAmountOut, received);
        }
        require(IERC20Settler(slippage.buyToken).transfer(slippage.recipient, received));
        return true;
    }
}
