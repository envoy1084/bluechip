// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {PaperFactory} from "./PaperFactory.sol";
import {PaperPool} from "./PaperPool.sol";

/// @notice Slipstream's path encoding over paper's pools, for paper's router, aggregator and 0x Settler:
/// `token ‖ int24 tickSpacing ‖ token …`, one to three hops.
/// @dev A path runs once its input is at its first pool: each pool pays the next one directly, the last pays the
/// recipient.
library PaperPaths {
    /// @notice One route of an opaque venue's trade (paper's Kyber `targetData`, paper's 0x actions): a path and the
    /// input it takes.
    struct Leg {
        bytes path;
        uint256 amountIn;
    }

    uint256 internal constant MAX_HOPS = 3;
    uint256 private constant ADDRESS = 20;
    uint256 private constant HOP = 23;

    /// @notice The path isn't a token and one to three hops.
    error InvalidPath();
    /// @notice There is no pool of a hop's two tokens at its tick spacing.
    error UnknownPool();

    /// @notice How many hops `path` has, if it is a path.
    function hops(bytes memory path) internal pure returns (uint256 count) {
        if (path.length < ADDRESS + HOP || (path.length - ADDRESS) % HOP != 0) revert InvalidPath();
        count = (path.length - ADDRESS) / HOP;
        if (count > MAX_HOPS) revert InvalidPath();
    }

    function tokenIn(bytes memory path) internal pure returns (address) {
        return _token(path, 0);
    }

    function tokenOut(bytes memory path) internal pure returns (address) {
        return _token(path, hops(path) * HOP);
    }

    /// @notice The pool of hop `index`, and the token it takes.
    function pool(PaperFactory factory, bytes memory path, uint256 index)
        internal
        view
        returns (address hopPool, address hopIn)
    {
        uint256 start = index * HOP;
        hopIn = _token(path, start);
        int24 spacing;
        assembly ("memory-safe") {
            spacing := signextend(2, shr(232, mload(add(add(path, 0x20), add(start, 20)))))
        }
        hopPool = factory.getPool(hopIn, _token(path, start + HOP), spacing);
        if (hopPool == address(0)) revert UnknownPool();
    }

    /// @notice Swaps through every hop of `path`, whose input is already at its first pool, paying `recipient`.
    function run(PaperFactory factory, bytes memory path, address recipient) internal returns (uint256 amountOut) {
        uint256 count = hops(path);
        (address current, address currentIn) = pool(factory, path, 0);
        for (uint256 i = 0; i < count; ++i) {
            bool last = i + 1 == count;
            address next = address(0);
            address nextIn = address(0);
            if (!last) (next, nextIn) = pool(factory, path, i + 1);
            amountOut = PaperPool(current).swap(last ? recipient : next, currentIn);
            (current, currentIn) = (next, nextIn);
        }
    }

    /// @notice What `amountIn` buys through `path` now.
    function quote(PaperFactory factory, bytes memory path, uint256 amountIn) internal view returns (uint256 amount) {
        amount = amountIn;
        uint256 count = hops(path);
        for (uint256 i = 0; i < count; ++i) {
            (address hopPool, address hopIn) = pool(factory, path, i);
            amount = PaperPool(hopPool).quote(hopIn, amount);
        }
    }

    function _token(bytes memory path, uint256 start) private pure returns (address token) {
        assembly ("memory-safe") {
            token := shr(96, mload(add(add(path, 0x20), start)))
        }
    }
}
