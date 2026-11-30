// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {LibERC7579} from "solady/accounts/LibERC7579.sol";

import {UserOpCalls} from "namera/policies/lib/UserOpCalls.sol";

import {PaperPaths} from "../../src/paper/PaperPaths.sol";
import {IAllowanceHolder, IKyberRouter, ISettler, ISlipstreamRouter} from "./Venues.sol";

/// @notice Builds an agent's calls and the `execute` calldata carrying them, encoded from the venues' own ABIs.
library TradeCalls {
    /// @dev ERC-7579 `execute(bytes32 mode, bytes executionCalldata)`, Kernel's and every 7579 account's.
    bytes4 internal constant EXECUTE = 0xe9ae5c53;

    function approve(address token, address spender, uint256 amount) internal pure returns (UserOpCalls.Call memory) {
        return UserOpCalls.Call(token, 0, abi.encodeWithSignature("approve(address,uint256)", spender, amount));
    }

    function exactInputSingle(
        address router,
        address tokenIn,
        address tokenOut,
        int24 tickSpacing,
        address recipient,
        uint256 amountIn,
        uint256 minOut
    ) internal pure returns (UserOpCalls.Call memory) {
        return UserOpCalls.Call(
            router,
            0,
            abi.encodeCall(
                ISlipstreamRouter.exactInputSingle,
                (ISlipstreamRouter.ExactInputSingleParams(
                        tokenIn, tokenOut, tickSpacing, recipient, type(uint256).max, amountIn, minOut, 0
                    ))
            )
        );
    }

    function exactInput(address router, bytes memory route, address recipient, uint256 amountIn, uint256 minOut)
        internal
        pure
        returns (UserOpCalls.Call memory)
    {
        return UserOpCalls.Call(
            router,
            0,
            abi.encodeCall(
                ISlipstreamRouter.exactInput,
                (ISlipstreamRouter.ExactInputParams(route, recipient, type(uint256).max, amountIn, minOut))
            )
        );
    }

    /// @notice A Slipstream path: the first token, then `tickSpacing ‖ token` per hop.
    function path(address tokenA, int24 spacingAB, address tokenB) internal pure returns (bytes memory) {
        return abi.encodePacked(tokenA, spacingAB, tokenB);
    }

    function path(address tokenA, int24 spacingAB, address tokenB, int24 spacingBC, address tokenC)
        internal
        pure
        returns (bytes memory)
    {
        return abi.encodePacked(tokenA, spacingAB, tokenB, spacingBC, tokenC);
    }

    function path(
        address tokenA,
        int24 spacingAB,
        address tokenB,
        int24 spacingBC,
        address tokenC,
        int24 spacingCD,
        address tokenD
    ) internal pure returns (bytes memory) {
        return abi.encodePacked(tokenA, spacingAB, tokenB, spacingBC, tokenC, spacingCD, tokenD);
    }

    /// @notice A Kyber swap description as the API builds one for a plain route: no fees, no permit, flags `0x200`.
    function kyberDescription(address srcToken, address dstToken, address receiver, uint256 amount, uint256 minReturn)
        internal
        pure
        returns (IKyberRouter.SwapDescriptionV2 memory desc)
    {
        desc.srcToken = srcToken;
        desc.dstToken = dstToken;
        desc.srcReceivers = new address[](1);
        desc.srcReceivers[0] = address(0x8F10B468b06c6FD214B65F87778827F7D113f996);
        desc.srcAmounts = new uint256[](1);
        desc.srcAmounts[0] = amount;
        desc.dstReceiver = receiver;
        desc.amount = amount;
        desc.minReturnAmount = minReturn;
        desc.flags = 0x200;
    }

    function kyberSwap(address router, IKyberRouter.SwapDescriptionV2 memory desc)
        internal
        pure
        returns (UserOpCalls.Call memory)
    {
        IKyberRouter.SwapExecutionParams memory execution = IKyberRouter.SwapExecutionParams({
            callTarget: desc.srcReceivers.length == 0 ? address(0) : desc.srcReceivers[0],
            approveTarget: address(0),
            targetData: hex"c0ffee",
            desc: desc,
            clientData: ""
        });
        return UserOpCalls.Call(router, 0, abi.encodeCall(IKyberRouter.swap, (execution)));
    }

    function zeroExExec(
        address allowanceHolder,
        address settler,
        address token,
        uint256 amount,
        address recipient,
        address buyToken,
        uint256 minOut
    ) internal pure returns (UserOpCalls.Call memory) {
        bytes memory settlement = abi.encodeCall(
            ISettler.execute, (ISettler.AllowedSlippage(recipient, buyToken, minOut), new bytes[](0), bytes32(0))
        );
        return UserOpCalls.Call(
            allowanceHolder,
            0,
            abi.encodeCall(IAllowanceHolder.exec, (settler, token, amount, payable(settler), settlement))
        );
    }

    /// @notice Paper's Kyber swap (`PaperAggregator`): Kyber's calldata, its route the paper legs, `desc`'s flags as the API
    /// sets them.
    function paperKyberSwap(
        address aggregator,
        IKyberRouter.SwapDescriptionV2 memory desc,
        PaperPaths.Leg[] memory legs
    ) internal pure returns (UserOpCalls.Call memory) {
        desc.srcReceivers = new address[](0);
        desc.srcAmounts = new uint256[](0);
        IKyberRouter.SwapExecutionParams memory execution = IKyberRouter.SwapExecutionParams({
            callTarget: aggregator, approveTarget: aggregator, targetData: abi.encode(legs), desc: desc, clientData: ""
        });
        return UserOpCalls.Call(aggregator, 0, abi.encodeCall(IKyberRouter.swap, (execution)));
    }

    /// @notice Paper's 0x trade: `exec` on paper's holder handing `token` to paper's Settler, its actions the paper legs.
    function paperZeroExExec(
        address allowanceHolder,
        address settler,
        address token,
        uint256 amount,
        ISettler.AllowedSlippage memory slippage,
        PaperPaths.Leg[] memory legs
    ) internal pure returns (UserOpCalls.Call memory) {
        bytes[] memory actions = new bytes[](legs.length);
        for (uint256 i = 0; i < legs.length; ++i) {
            actions[i] = abi.encode(legs[i]);
        }
        bytes memory settlement = abi.encodeCall(ISettler.execute, (slippage, actions, bytes32(0)));
        return UserOpCalls.Call(
            allowanceHolder,
            0,
            abi.encodeCall(IAllowanceHolder.exec, (settler, token, amount, payable(settler), settlement))
        );
    }

    /// @notice `execute` carrying `calls` as an ERC-7579 batch, with the agent's stated time appended (the word Namera's
    /// policies read; accounts ignore trailing calldata).
    function execute(UserOpCalls.Call[] memory calls, uint256 time) internal pure returns (bytes memory) {
        return abi.encodePacked(executeWithoutTime(calls), time);
    }

    function executeWithoutTime(UserOpCalls.Call[] memory calls) internal pure returns (bytes memory) {
        bytes32 mode =
            LibERC7579.encodeMode(LibERC7579.CALLTYPE_BATCH, LibERC7579.EXECTYPE_DEFAULT, bytes4(0), bytes22(0));
        return abi.encodeWithSelector(EXECUTE, mode, abi.encode(calls));
    }

    function pair(UserOpCalls.Call memory approval, UserOpCalls.Call memory swapCall)
        internal
        pure
        returns (UserOpCalls.Call[] memory calls)
    {
        calls = new UserOpCalls.Call[](2);
        calls[0] = approval;
        calls[1] = swapCall;
    }

    function pairs(
        UserOpCalls.Call memory approvalA,
        UserOpCalls.Call memory swapA,
        UserOpCalls.Call memory approvalB,
        UserOpCalls.Call memory swapB
    ) internal pure returns (UserOpCalls.Call[] memory calls) {
        calls = new UserOpCalls.Call[](4);
        calls[0] = approvalA;
        calls[1] = swapA;
        calls[2] = approvalB;
        calls[3] = swapB;
    }
}
