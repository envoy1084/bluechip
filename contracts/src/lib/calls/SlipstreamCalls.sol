// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {CallArgs, Swap} from "./CallArgs.sol";

/// @notice Aerodrome Slipstream's router calls an agent may make: `exactInputSingle` in one listed pool, and
/// `exactInput` along a path of up to `MAX_HOPS` listed pools, each paying the account and asking a minimum out.
/// `pools` lists the pools allowed: 16 bytes each, a pool's key (`poolKey`).
library SlipstreamCalls {
    /// @dev `exactInputSingle((address,address,int24,address,uint256,uint256,uint256,uint160))`.
    bytes4 internal constant EXACT_INPUT_SINGLE = 0xa026383e;
    /// @dev `exactInput((bytes,address,uint256,uint256,uint256))`.
    bytes4 internal constant EXACT_INPUT = 0xc04b8d59;
    uint256 internal constant MAX_HOPS = 3;

    /// @dev `exactInputSingle`'s arguments are 8 static words.
    uint256 private constant SINGLE_LENGTH = 4 + 8 * 32;
    /// @dev A path is a token, then `tickSpacing ‖ token` per hop.
    uint256 private constant TOKEN = 20;
    uint256 private constant HOP = 23;

    /// @notice The leg of an `exactInputSingle` call, if it swaps in a listed pool, pays `account`, asks a minimum
    /// out and sets no price limit.
    function single(bytes memory data, address account, bytes memory pools)
        internal
        pure
        returns (bool ok, Swap memory leg)
    {
        if (data.length != SINGLE_LENGTH) return (false, leg);

        address recipient;
        int24 tickSpacing;
        uint256 minOut;
        uint256 priceLimit;
        bool read = true;
        bool fieldOk;
        (fieldOk, leg.tokenIn) = CallArgs.addr(data, 4);
        read = read && fieldOk;
        (fieldOk, leg.tokenOut) = CallArgs.addr(data, 4 + 32);
        read = read && fieldOk;
        (fieldOk, tickSpacing) = CallArgs.int24At(data, 4 + 64);
        read = read && fieldOk;
        (fieldOk, recipient) = CallArgs.addr(data, 4 + 96);
        read = read && fieldOk;
        (, leg.amountIn) = CallArgs.word(data, 4 + 160);
        (, minOut) = CallArgs.word(data, 4 + 192);
        (, priceLimit) = CallArgs.word(data, 4 + 224);

        ok = read && recipient == account && leg.amountIn != 0 && minOut != 0 && priceLimit == 0
            && leg.tokenIn != leg.tokenOut && hasPool(pools, leg.tokenIn, leg.tokenOut, tickSpacing);
    }

    /// @notice The leg of an `exactInput` call, if its path has 1 to `MAX_HOPS` hops through listed pools with no token
    /// twice, and it pays `account` and asks a minimum out. The leg runs from the path's first token to its last.
    function path(bytes memory data, address account, bytes memory pools)
        internal
        pure
        returns (bool ok, Swap memory leg)
    {
        // The one argument is a tuple with a dynamic member, so its head holds its offset.
        (bool read, uint256 params) = CallArgs.tail(data, 4, 4);
        if (!read) return (false, leg);

        uint256 pathStart;
        address recipient;
        uint256 minOut;
        uint256 length;
        bool fieldOk;
        (fieldOk, pathStart) = CallArgs.tail(data, params, params);
        read = fieldOk;
        (fieldOk, recipient) = CallArgs.addr(data, params + 32);
        read = read && fieldOk;
        (fieldOk, leg.amountIn) = CallArgs.word(data, params + 96);
        read = read && fieldOk;
        (fieldOk, minOut) = CallArgs.word(data, params + 128);
        read = read && fieldOk;
        if (!read) return (false, leg);
        (read, length) = CallArgs.lengthAt(data, pathStart, 1);
        if (!read || recipient != account || leg.amountIn == 0 || minOut == 0) return (false, leg);

        if (length < TOKEN + HOP || (length - TOKEN) % HOP != 0) return (false, leg);
        uint256 hops = (length - TOKEN) / HOP;
        if (hops > MAX_HOPS) return (false, leg);

        return _checkHops(data, pathStart + 32, hops, pools, leg);
    }

    /// @dev Every hop's pool listed and no token twice; fills the leg's tokens from the path's ends.
    function _checkHops(bytes memory data, uint256 start, uint256 hops, bytes memory pools, Swap memory leg)
        private
        pure
        returns (bool, Swap memory)
    {
        address[MAX_HOPS + 1] memory tokens;
        tokens[0] = _token(data, start);
        for (uint256 i; i < hops; ++i) {
            int24 tickSpacing = _tickSpacing(data, start + TOKEN + i * HOP);
            address next = _token(data, start + TOKEN + i * HOP + 3);
            for (uint256 j; j <= i; ++j) {
                if (tokens[j] == next) return (false, leg);
            }
            if (!hasPool(pools, tokens[i], next, tickSpacing)) return (false, leg);
            tokens[i + 1] = next;
        }
        leg.tokenIn = tokens[0];
        leg.tokenOut = tokens[hops];
        return (true, leg);
    }

    /// @notice A pool's key: the high 128 bits of its sorted tokens and tick spacing, hashed. Never 0 for a real pool.
    function poolKey(address tokenA, address tokenB, int24 tickSpacing) internal pure returns (uint128) {
        (address token0, address token1) = tokenA < tokenB ? (tokenA, tokenB) : (tokenB, tokenA);
        return uint128(uint256(keccak256(abi.encode(token0, token1, tickSpacing))) >> 128);
    }

    /// @notice Whether the pool of `tokenA`, `tokenB` and `tickSpacing` is in `pools`.
    function hasPool(bytes memory pools, address tokenA, address tokenB, int24 tickSpacing)
        internal
        pure
        returns (bool)
    {
        uint256 key = poolKey(tokenA, tokenB, tickSpacing);
        uint256 count = pools.length / 16;
        for (uint256 i; i < count; ++i) {
            uint256 listed;
            assembly ("memory-safe") {
                listed := shr(128, mload(add(add(pools, 0x20), shl(4, i))))
            }
            if (listed == key) return true;
        }
        return false;
    }

    function _token(bytes memory data, uint256 position) private pure returns (address token) {
        assembly ("memory-safe") {
            token := shr(96, mload(add(add(data, 0x20), position)))
        }
    }

    function _tickSpacing(bytes memory data, uint256 position) private pure returns (int24 tickSpacing) {
        assembly ("memory-safe") {
            tickSpacing := signextend(2, shr(232, mload(add(add(data, 0x20), position))))
        }
    }
}
