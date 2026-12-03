// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {SafeTransferLib} from "solady/utils/SafeTransferLib.sol";

import {KyberCalls} from "../venues/calls/KyberCalls.sol";
import {PaperFactory} from "./PaperFactory.sol";
import {PaperPaths} from "./PaperPaths.sol";

/// @title PaperAggregator
/// @notice Paper's KyberSwap: called exactly like `MetaAggregationRouterV2.swap`, so `KyberCalls` reads it as it reads
/// Kyber, and opaque to validation in the same way. Its route (`targetData`) is the legs bluechip's route planner
/// chose, `abi.encode(PaperPaths.Leg[])`: paths over paper's pools and the input each takes, which may split a trade
/// across pools or go from one stock to another through USDC, as Kyber's executor would. It pulls the input from the
/// caller, runs the legs, and pays the receiver at least the minimum return.
/// @dev Kyber's fees, permit, partial fills and source receivers have no paper counterpart: a swap asking for any is
/// refused, as `KyberCalls` refuses an agent's.
contract PaperAggregator {
    /// @notice Kyber's `SwapDescriptionV2`.
    struct SwapDescriptionV2 {
        address srcToken;
        address dstToken;
        address[] srcReceivers;
        uint256[] srcAmounts;
        address[] feeReceivers;
        uint256[] feeAmounts;
        address dstReceiver;
        uint256 amount;
        uint256 minReturnAmount;
        uint256 flags;
        bytes permit;
    }

    /// @notice Kyber's `SwapExecutionParams`; `callTarget` and `approveTarget` are Kyber's executor's, unused here.
    struct SwapExecutionParams {
        address callTarget;
        address approveTarget;
        bytes targetData;
        SwapDescriptionV2 desc;
        bytes clientData;
    }

    PaperFactory internal immutable FACTORY;

    /// @notice Kyber's `Swapped`.
    event Swapped(
        address sender,
        address srcToken,
        address dstToken,
        address dstReceiver,
        uint256 spentAmount,
        uint256 returnAmount
    );

    /// @notice The swap asks for something paper's aggregator doesn't do: ETH, fees, a permit, source receivers or a
    /// flag the router acts on (bits the router never reads, as the API's `0x200`, pass).
    error Unsupported();
    /// @notice The legs don't take the swap's amount, or a leg doesn't go from its source token to its destination.
    error InvalidRoute();

    // forge-lint: disable-next-line(missing-zero-check)
    constructor(PaperFactory factory_) {
        FACTORY = factory_;
    }

    /// @notice Swaps `execution.desc.amount` of its source token through the legs of `targetData`, paying its receiver
    /// (the caller when zero) at least its minimum return.
    function swap(SwapExecutionParams calldata execution)
        external
        payable
        returns (uint256 returnAmount, uint256 gasUsed)
    {
        uint256 gasBefore = gasleft();
        SwapDescriptionV2 calldata desc = execution.desc;
        if (
            msg.value != 0 || desc.flags & KyberCalls.FORBIDDEN_FLAGS != 0 || desc.srcReceivers.length != 0
                || desc.feeReceivers.length != 0 || desc.permit.length != 0
        ) revert Unsupported();

        PaperPaths.Leg[] memory legs = abi.decode(execution.targetData, (PaperPaths.Leg[]));
        uint256 total = 0;
        for (uint256 i = 0; i < legs.length; ++i) {
            bytes memory path = legs[i].path;
            if (PaperPaths.tokenIn(path) != desc.srcToken || PaperPaths.tokenOut(path) != desc.dstToken) {
                revert InvalidRoute();
            }
            total += legs[i].amountIn;

            (address first,) = PaperPaths.pool(FACTORY, path, 0);
            SafeTransferLib.safeTransferFrom(desc.srcToken, msg.sender, first, legs[i].amountIn);
            returnAmount += PaperPaths.run(FACTORY, path, address(this));
        }
        if (total != desc.amount) revert InvalidRoute();

        // Kyber's own message, so a failed paper trade reads as a failed Kyber trade.
        require(returnAmount >= desc.minReturnAmount, "Return amount is not enough");
        address receiver = desc.dstReceiver == address(0) ? msg.sender : desc.dstReceiver;
        SafeTransferLib.safeTransfer(desc.dstToken, receiver, returnAmount);

        // forge-lint: disable-next-line(reentrancy-events)
        emit Swapped(msg.sender, desc.srcToken, desc.dstToken, receiver, total, returnAmount);
        gasUsed = gasBefore - gasleft();
    }
}
