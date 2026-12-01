// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {CallArgs, Swap} from "./CallArgs.sol";

/// @notice 0x's `AllowanceHolder.exec` handing the tokens to its Settler's `execute`, read at the outer layer: the
/// Settler's actions are opaque, so only the operator and target, the token and amount, and `execute`'s slippage terms
/// (recipient, token bought, minimum out) are checked.
/// @dev Layouts from the verified sources on Base: `AllowanceHolder` (`0x0000000000001fF3684f28c67538d4D072C22734`,
/// dispatched by its fallback) `exec(address operator, address token, uint256 amount, address target, bytes data)`;
/// the Settler `execute((address recipient, address buyToken, uint256 minAmountOut) slippage, bytes[] actions,
/// bytes32 zid)`, its slippage tuple static, so inline right after the selector.
library ZeroExCalls {
    /// @dev `exec(address,address,uint256,address,bytes)`.
    bytes4 internal constant EXEC = 0x2213bc0b;
    /// @dev `execute((address,address,uint256),bytes[],bytes32)`; not `executeWithPermit`.
    bytes4 internal constant EXECUTE = 0x1fff991f;

    /// @notice The leg of an `exec` call, if both its operator and target are `settler`, its data is the Settler's
    /// `execute`, and that pays `account` and asks a minimum out.
    function exec(bytes memory data, address account, address settler)
        internal
        pure
        returns (bool ok, Swap memory leg)
    {
        bool read;
        bool fieldOk;
        address operator;
        address target;
        uint256 inner;
        (fieldOk, operator) = CallArgs.addr(data, 4);
        read = fieldOk;
        (fieldOk, leg.tokenIn) = CallArgs.addr(data, 4 + 32);
        read = read && fieldOk;
        (fieldOk, leg.amountIn) = CallArgs.word(data, 4 + 64);
        read = read && fieldOk;
        (fieldOk, target) = CallArgs.addr(data, 4 + 96);
        read = read && fieldOk;
        (fieldOk, inner) = CallArgs.tail(data, 4, 4 + 128);
        read = read && fieldOk;
        if (!read || operator != settler || target != settler) return (false, leg);

        // `execute`'s data: a length word, then its selector and its slippage tuple's three words.
        uint256 length;
        (read, length) = CallArgs.lengthAt(data, inner, 1);
        if (!read || length < 4 + 96) return (false, leg);
        uint256 args = inner + 32 + 4;
        if (_selectorAt(data, inner + 32) != EXECUTE) return (false, leg);

        address recipient;
        uint256 minOut;
        (fieldOk, recipient) = CallArgs.addr(data, args);
        read = fieldOk;
        (fieldOk, leg.tokenOut) = CallArgs.addr(data, args + 32);
        read = read && fieldOk;
        (fieldOk, minOut) = CallArgs.word(data, args + 64);
        read = read && fieldOk;

        ok = read && recipient == account && leg.amountIn != 0 && minOut != 0 && leg.tokenIn != leg.tokenOut;
    }

    function _selectorAt(bytes memory data, uint256 position) private pure returns (bytes4 value) {
        assembly ("memory-safe") {
            value := mload(add(add(data, 0x20), position))
        }
    }
}
