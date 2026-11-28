// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {SafeTransferLib} from "solady/utils/SafeTransferLib.sol";

import {PaperFactory} from "./PaperFactory.sol";
import {PaperPaths} from "./PaperPaths.sol";
import {PaperPool} from "./PaperPool.sol";

/// @title PaperRouter
/// @notice Paper's swap router, called exactly like Slipstream's `exactInputSingle` and `exactInput`: it pulls the
/// input from the caller into the first pool, the pools pay along the path, and it reverts with Slipstream's messages
/// past the deadline or under the minimum out.
contract PaperRouter {
    /// @notice Slipstream's `ExactInputSingleParams`.
    struct ExactInputSingleParams {
        address tokenIn;
        address tokenOut;
        int24 tickSpacing;
        address recipient;
        uint256 deadline;
        uint256 amountIn;
        uint256 amountOutMinimum;
        uint160 sqrtPriceLimitX96;
    }

    /// @notice Slipstream's `ExactInputParams`.
    struct ExactInputParams {
        bytes path;
        address recipient;
        uint256 deadline;
        uint256 amountIn;
        uint256 amountOutMinimum;
    }

    PaperFactory internal immutable FACTORY;

    /// @notice Paper pools have no price curve to stop on, and take no ETH.
    error Unsupported();

    // forge-lint: disable-next-line(missing-zero-check)
    constructor(PaperFactory factory_) {
        FACTORY = factory_;
    }

    function factory() external view returns (address) {
        return address(FACTORY);
    }

    /// @notice Swaps `amountIn` of `tokenIn` for at least `amountOutMinimum` of `tokenOut`, paid to `recipient`.
    function exactInputSingle(ExactInputSingleParams calldata params) external payable returns (uint256 amountOut) {
        _check(params.deadline);
        if (params.sqrtPriceLimitX96 != 0) revert Unsupported();

        address pool = FACTORY.getPool(params.tokenIn, params.tokenOut, params.tickSpacing);
        if (pool == address(0)) revert PaperPaths.UnknownPool();

        SafeTransferLib.safeTransferFrom(params.tokenIn, msg.sender, pool, params.amountIn);
        amountOut = PaperPool(pool).swap(params.recipient, params.tokenIn);
        require(amountOut >= params.amountOutMinimum, "Too little received");
    }

    /// @notice Swaps `amountIn` of the path's first token through its hops for at least `amountOutMinimum` of its last,
    /// paid to `recipient`.
    function exactInput(ExactInputParams calldata params) external payable returns (uint256 amountOut) {
        _check(params.deadline);
        bytes memory path = params.path;

        (address first, address tokenIn) = PaperPaths.pool(FACTORY, path, 0);
        SafeTransferLib.safeTransferFrom(tokenIn, msg.sender, first, params.amountIn);
        amountOut = PaperPaths.run(FACTORY, path, params.recipient);
        require(amountOut >= params.amountOutMinimum, "Too little received");
    }

    function _check(uint256 deadline) internal view {
        // Slipstream's own revert strings, so a failed paper trade reads as a failed Base trade.
        // forge-lint: disable-next-line(block-timestamp)
        require(block.timestamp <= deadline, "Transaction too old");
        if (msg.value != 0) revert Unsupported();
    }
}
