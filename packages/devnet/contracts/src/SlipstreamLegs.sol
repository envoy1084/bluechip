// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.30;

interface IERC20Legs {
    function approve(address spender, uint256 amount) external returns (bool);
}

interface ISwapRouter {
    struct ExactInputParams {
        bytes path;
        address recipient;
        uint256 deadline;
        uint256 amountIn;
        uint256 amountOutMinimum;
    }

    function exactInput(ExactInputParams calldata params) external payable returns (uint256 amountOut);
}

/// @notice The devnet's routes for its Kyber and 0x stand-ins: each leg a Slipstream path (`token ‖ int24 spacing ‖
/// token …`) and the input it takes, swapped through MetaDEX's router from the stand-in's own balance.
library SlipstreamLegs {
    struct Leg {
        bytes path;
        uint256 amountIn;
    }

    error InvalidLeg();

    /// @notice The path's first token.
    function tokenIn(bytes memory path) internal pure returns (address token) {
        if (path.length < 43) revert InvalidLeg();
        assembly ("memory-safe") {
            token := shr(96, mload(add(path, 32)))
        }
    }

    /// @notice The path's last token.
    function tokenOut(bytes memory path) internal pure returns (address token) {
        if (path.length < 43 || (path.length - 20) % 23 != 0) revert InvalidLeg();
        assembly ("memory-safe") {
            token := shr(96, mload(add(add(path, 32), sub(mload(path), 20))))
        }
    }

    /// @notice Swaps `leg` through `router`, paying this contract, and returns what arrived.
    function run(ISwapRouter router, Leg memory leg) internal returns (uint256) {
        IERC20Legs(tokenIn(leg.path)).approve(address(router), leg.amountIn);
        return router.exactInput(
            ISwapRouter.ExactInputParams({
                path: leg.path,
                recipient: address(this),
                deadline: block.timestamp,
                amountIn: leg.amountIn,
                amountOutMinimum: 0
            })
        );
    }
}
