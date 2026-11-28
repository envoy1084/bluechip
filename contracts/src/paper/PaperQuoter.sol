// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {PaperFactory} from "./PaperFactory.sol";
import {PaperPaths} from "./PaperPaths.sol";
import {PaperPool} from "./PaperPool.sol";

/// @title PaperQuoter
/// @notice Quotes paper swaps exactly as they would fill: one pool called like Aerodrome's MetaQuoter
/// (`quoteExactInputSingleV3`), and a path of up to three hops.
contract PaperQuoter {
    PaperFactory internal immutable FACTORY;

    /// @notice Paper pools have no price curve to stop on.
    error Unsupported();

    // forge-lint: disable-next-line(missing-zero-check)
    constructor(PaperFactory factory_) {
        FACTORY = factory_;
    }

    /// @notice What `amountIn` of `tokenIn` buys in `pool` now, the pool's price (paper fills don't move it) and no
    /// ticks crossed.
    function quoteExactInputSingleV3(address pool, address tokenIn, uint256 amountIn, uint160 sqrtPriceLimitX96)
        external
        view
        returns (uint256 amountOut, uint160 sqrtPriceX96After, uint32 initializedTicksCrossed)
    {
        if (sqrtPriceLimitX96 != 0) revert Unsupported();
        amountOut = PaperPool(pool).quote(tokenIn, amountIn);
        // forge-lint: disable-next-line(unused-return)
        (sqrtPriceX96After,,,,,) = PaperPool(pool).slot0();
        return (amountOut, sqrtPriceX96After, 0);
    }

    /// @notice What `amountIn` of `path`'s first token buys through its hops now (Slipstream's path encoding).
    function quoteExactInput(bytes calldata path, uint256 amountIn) external view returns (uint256 amountOut) {
        return PaperPaths.quote(FACTORY, path, amountIn);
    }
}
