// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {CallArgs, Swap} from "./CallArgs.sol";

/// @notice KyberSwap's `MetaAggregationRouterV2.swap`, read at its outer layer: the route itself (`targetData`) is
/// opaque, so only the tokens, the amount, who receives the output, the minimum out, fees, permit and flags are checked.
/// @dev Layout from the router's verified source on Base (`0x6131B5fae19EA4f9D964eAc0408E4408b66337b5`):
/// `swap(SwapExecutionParams)`, with `SwapExecutionParams(callTarget, approveTarget, targetData, desc, clientData)` and
/// `SwapDescriptionV2(srcToken, dstToken, srcReceivers, srcAmounts, feeReceivers, feeAmounts, dstReceiver, amount,
/// minReturnAmount, flags, permit)`.
library KyberCalls {
    /// @dev `swap((address,address,bytes,(address,address,address[],uint256[],address[],uint256[],address,uint256,uint256,uint256,bytes),bytes))`.
    bytes4 internal constant SWAP = 0xe21fd0e9;

    /// @dev The flags the router acts on that an agent's swap may not set: partial fill (`0x01`), extra ETH (`0x02`),
    /// claiming the input by permit (`0x04`), gas-token burns (`0x08`, `0x10`), fees on the output and in basis
    /// points (`0x40`, `0x80`) and approving instead of transferring (`0x100`). Simple mode (`0x20`) and bits the
    /// router never reads (Kyber's API sets `0x200`) pass.
    uint256 internal constant FORBIDDEN_FLAGS = 0x1DF;

    /// @dev Positions of the words read, in their tuple's head.
    uint256 private constant DESC = 3 * 32;
    uint256 private constant SRC_TOKEN = 0;
    uint256 private constant DST_TOKEN = 32;
    uint256 private constant FEE_RECEIVERS = 4 * 32;
    uint256 private constant FEE_AMOUNTS = 5 * 32;
    uint256 private constant DST_RECEIVER = 6 * 32;
    uint256 private constant AMOUNT = 7 * 32;
    uint256 private constant MIN_RETURN = 8 * 32;
    uint256 private constant FLAGS = 9 * 32;
    uint256 private constant PERMIT = 10 * 32;

    /// @notice The leg of a `swap` call, if it pays `account` (or `msg.sender`, the account, with a receiver of 0),
    /// asks a minimum return, takes no fee, carries no permit and sets no forbidden flag.
    function swap(bytes memory data, address account) internal pure returns (bool ok, Swap memory leg) {
        (bool read, uint256 execution) = CallArgs.tail(data, 4, 4);
        if (!read) return (false, leg);
        uint256 desc;
        (read, desc) = CallArgs.tail(data, execution, execution + DESC);
        if (!read) return (false, leg);

        bool fieldOk;
        address receiver;
        uint256 minReturn;
        uint256 flags;
        (fieldOk, leg.tokenIn) = CallArgs.addr(data, desc + SRC_TOKEN);
        read = fieldOk;
        (fieldOk, leg.tokenOut) = CallArgs.addr(data, desc + DST_TOKEN);
        read = read && fieldOk;
        (fieldOk, receiver) = CallArgs.addr(data, desc + DST_RECEIVER);
        read = read && fieldOk;
        (fieldOk, leg.amountIn) = CallArgs.word(data, desc + AMOUNT);
        read = read && fieldOk;
        (fieldOk, minReturn) = CallArgs.word(data, desc + MIN_RETURN);
        read = read && fieldOk;
        (fieldOk, flags) = CallArgs.word(data, desc + FLAGS);
        read = read && fieldOk;
        if (!read) return (false, leg);

        bool paysAccount = receiver == account || receiver == address(0);
        ok = paysAccount && leg.amountIn != 0 && minReturn != 0 && flags & FORBIDDEN_FLAGS == 0
            && leg.tokenIn != leg.tokenOut && _isEmpty(data, desc, FEE_RECEIVERS, 32)
            && _isEmpty(data, desc, FEE_AMOUNTS, 32) && _isEmpty(data, desc, PERMIT, 1);
    }

    /// @dev Whether the dynamic member whose head word sits at `field` in the tuple at `tuple` has length 0.
    function _isEmpty(bytes memory data, uint256 tuple, uint256 field, uint256 unit) private pure returns (bool) {
        (bool ok, uint256 start) = CallArgs.tail(data, tuple, tuple + field);
        if (!ok) return false;
        uint256 length;
        (ok, length) = CallArgs.lengthAt(data, start, unit);
        return ok && length == 0;
    }
}
