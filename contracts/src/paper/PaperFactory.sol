// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {Ownable} from "solady/auth/Ownable.sol";

import {PaperPool} from "./PaperPool.sol";

/// @title PaperFactory
/// @notice Paper's pools, found like Slipstream's (`getPool(tokenA, tokenB, tickSpacing)`). Its owner (bluechip's
/// operator) creates them.
contract PaperFactory is Ownable {
    /// @notice Test USDC: the one token priced without a feed, at $1.
    address public immutable USDC;

    /// @notice The pool of two tokens at a tick spacing, in either order; zero when there is none.
    mapping(address tokenA => mapping(address tokenB => mapping(int24 tickSpacing => address pool))) public getPool;

    /// @notice Slipstream's `PoolCreated`.
    event PoolCreated(address indexed token0, address indexed token1, int24 indexed tickSpacing, address pool);

    /// @notice There already is a pool of the two tokens at that tick spacing.
    error PoolExists();
    /// @notice Two different tokens, a feed for each but USDC, and a fee under 100% are required.
    error InvalidPool();

    // forge-lint: disable-next-line(missing-zero-check)
    constructor(address owner_, address usdc) {
        _initializeOwner(owner_);
        USDC = usdc;
    }

    /// @notice Creates the pool of `tokenA` (priced by `feedA`) and `tokenB` (by `feedB`) at `tickSpacing`, keeping
    /// `fee` pips; USDC's feed is zero.
    function createPool(
        address tokenA,
        address feedA,
        address tokenB,
        address feedB,
        int24 tickSpacing,
        uint24 fee,
        PaperPool.Depth calldata depth
    ) external onlyOwner returns (address pool) {
        if (tokenA == address(0) || tokenB == address(0) || tokenA == tokenB || fee >= 1_000_000) {
            revert InvalidPool();
        }
        if ((feedA == address(0)) != (tokenA == USDC) || (feedB == address(0)) != (tokenB == USDC)) {
            revert InvalidPool();
        }
        if (getPool[tokenA][tokenB][tickSpacing] != address(0)) revert PoolExists();

        (address token0, address feed0, address token1, address feed1) =
            tokenA < tokenB ? (tokenA, feedA, tokenB, feedB) : (tokenB, feedB, tokenA, feedA);
        pool = address(new PaperPool(token0, feed0, token1, feed1, tickSpacing, fee, depth));
        getPool[tokenA][tokenB][tickSpacing] = pool;
        getPool[tokenB][tokenA][tickSpacing] = pool;
        // forge-lint: disable-next-line(reentrancy-events)
        emit PoolCreated(token0, token1, tickSpacing, pool);
    }
}
