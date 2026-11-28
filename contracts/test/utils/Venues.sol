// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

/// @notice The venues' functions as their verified sources on Base declare them, so calldata built here is what the
/// real contracts decode, and selectors come from the compiler, not from the policy's constants.
interface ISlipstreamRouter {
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

    struct ExactInputParams {
        bytes path;
        address recipient;
        uint256 deadline;
        uint256 amountIn;
        uint256 amountOutMinimum;
    }

    function exactInputSingle(ExactInputSingleParams calldata params) external payable returns (uint256 amountOut);
    function exactInput(ExactInputParams calldata params) external payable returns (uint256 amountOut);
}

/// @notice KyberSwap's `MetaAggregationRouterV2` (`0x6131B5fae19EA4f9D964eAc0408E4408b66337b5`).
interface IKyberRouter {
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

    function swap(SwapExecutionParams calldata execution) external payable returns (uint256, uint256);
    function swapGeneric(SwapExecutionParams calldata execution) external payable returns (uint256, uint256);
    function swapSimpleMode(
        address caller,
        SwapDescriptionV2 memory desc,
        bytes calldata executorData,
        bytes calldata clientData
    ) external returns (uint256, uint256);
}

/// @notice 0x's `AllowanceHolder` (`0x0000000000001fF3684f28c67538d4D072C22734`), dispatched by its fallback.
interface IAllowanceHolder {
    function exec(address operator, address token, uint256 amount, address payable target, bytes calldata data)
        external
        payable
        returns (bytes memory result);
}

/// @notice 0x's Settler (`BaseSettler`).
interface ISettler {
    struct AllowedSlippage {
        address recipient;
        address buyToken;
        uint256 minAmountOut;
    }

    function execute(AllowedSlippage calldata slippage, bytes[] calldata actions, bytes32 zid)
        external
        payable
        returns (bool);
    function executeWithPermit(
        AllowedSlippage calldata slippage,
        bytes[] calldata actions,
        bytes32 zid,
        bytes calldata permitData
    ) external payable returns (bool);
}
