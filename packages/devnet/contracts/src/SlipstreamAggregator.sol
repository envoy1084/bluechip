// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.30;

import {ISwapRouter, SlipstreamLegs} from "./SlipstreamLegs.sol";

interface IERC20Aggregator {
    function transfer(address to, uint256 amount) external returns (bool);
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
}

/// @notice The devnet's KyberSwap, at Kyber's router address: called exactly like `MetaAggregationRouterV2.swap`, so
/// `TradePolicy` reads it as Kyber. Its route (`targetData`) is `abi.encode(SlipstreamLegs.Leg[])`, swapped over the
/// devnet's pools, since Kyber's live routes can't match a captured state.
contract SlipstreamAggregator {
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

    struct SwapExecutionParams {
        address callTarget;
        address approveTarget;
        bytes targetData;
        SwapDescriptionV2 desc;
        bytes clientData;
    }

    ISwapRouter internal immutable ROUTER;

    event Swapped(
        address sender,
        address srcToken,
        address dstToken,
        address dstReceiver,
        uint256 spentAmount,
        uint256 returnAmount
    );

    error InvalidRoute();

    constructor(ISwapRouter router) {
        ROUTER = router;
    }

    function swap(SwapExecutionParams calldata execution) external returns (uint256 returnAmount, uint256 gasUsed) {
        uint256 gasBefore = gasleft();
        SwapDescriptionV2 calldata desc = execution.desc;
        SlipstreamLegs.Leg[] memory legs = abi.decode(execution.targetData, (SlipstreamLegs.Leg[]));

        require(IERC20Aggregator(desc.srcToken).transferFrom(msg.sender, address(this), desc.amount));
        uint256 total = 0;
        for (uint256 i = 0; i < legs.length; ++i) {
            if (
                SlipstreamLegs.tokenIn(legs[i].path) != desc.srcToken
                    || SlipstreamLegs.tokenOut(legs[i].path) != desc.dstToken
            ) revert InvalidRoute();
            total += legs[i].amountIn;
            returnAmount += SlipstreamLegs.run(ROUTER, legs[i]);
        }
        if (total != desc.amount) revert InvalidRoute();

        // Kyber's own message, so a failed devnet trade reads as a failed Kyber trade.
        require(returnAmount >= desc.minReturnAmount, "Return amount is not enough");
        address receiver = desc.dstReceiver == address(0) ? msg.sender : desc.dstReceiver;
        require(IERC20Aggregator(desc.dstToken).transfer(receiver, returnAmount));

        emit Swapped(msg.sender, desc.srcToken, desc.dstToken, receiver, total, returnAmount);
        gasUsed = gasBefore - gasleft();
    }
}
