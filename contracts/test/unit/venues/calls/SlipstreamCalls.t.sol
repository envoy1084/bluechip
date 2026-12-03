// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {Test} from "forge-std/Test.sol";

import {Swap} from "../../../../src/venues/calls/CallArgs.sol";
import {Agents} from "../../../utils/Agents.sol";
import {Base} from "../../../utils/Base.sol";
import {CallsHarness} from "../../../utils/CallsHarness.sol";
import {TradeCalls} from "../../../utils/TradeCalls.sol";
import {ISlipstreamRouter} from "../../../utils/Venues.sol";

/// @notice Reading Aerodrome Slipstream's `exactInputSingle` and `exactInput`, with Momentum's pools listed.
contract SlipstreamCallsTest is Test {
    CallsHarness internal calls;
    address internal account = makeAddr("account");

    function setUp() public {
        calls = new CallsHarness();
        calls.configure(Agents.momentumPools());
    }

    // `exactInputSingle`.

    function test_aSinglePoolSwapReadsAsItsLeg() public view {
        (bool ok, Swap memory leg) = calls.single(single(Base.USDC, Base.NVDA, 10, account, 400e6, 1), account);

        assertTrue(ok);
        assertEq(abi.encode(leg), abi.encode(Swap(Base.USDC, 400e6, Base.NVDA)));
    }

    function test_aSinglePoolSwapPayingAnotherAccountFails() public {
        assertSingleRefused(single(Base.USDC, Base.NVDA, 10, makeAddr("someone"), 400e6, 1));
    }

    function test_aSinglePoolSwapWithNoMinimumFails() public view {
        assertSingleRefused(single(Base.USDC, Base.NVDA, 10, account, 400e6, 0));
    }

    function test_aSinglePoolSwapOfNothingFails() public view {
        assertSingleRefused(single(Base.USDC, Base.NVDA, 10, account, 0, 1));
    }

    function test_aSinglePoolSwapInAnUnlistedPoolFails() public view {
        assertSingleRefused(single(Base.USDC, Base.NVDA, 100, account, 400e6, 1));
    }

    function test_aSinglePoolSwapWithAPriceLimitFails() public view {
        bytes memory data = abi.encodeCall(
            ISlipstreamRouter.exactInputSingle,
            (ISlipstreamRouter.ExactInputSingleParams(Base.USDC, Base.NVDA, 10, account, 0, 400e6, 1, 1))
        );

        assertSingleRefused(data);
    }

    function test_aSinglePoolSwapWithTrailingBytesFails() public view {
        assertSingleRefused(abi.encodePacked(single(Base.USDC, Base.NVDA, 10, account, 400e6, 1), bytes1(0)));
    }

    function test_aTickSpacingOutsideInt24Fails() public view {
        bytes memory data = single(Base.USDC, Base.NVDA, 10, account, 400e6, 1);
        assembly ("memory-safe") {
            // The third argument word: 10 with a bit set past int24's sign extension.
            mstore(add(add(data, 0x20), 68), or(10, shl(100, 1)))
        }

        assertSingleRefused(data);
    }

    // `exactInput`.

    function test_aOneHopPathReadsAsItsLeg() public view {
        (bool ok, Swap memory leg) =
            calls.path(path(TradeCalls.path(Base.NVDA, 10, Base.USDC), account, 1e8, 1), account);

        assertTrue(ok);
        assertEq(abi.encode(leg), abi.encode(Swap(Base.NVDA, 1e8, Base.USDC)));
    }

    function test_aThreeHopPathReadsFromItsFirstTokenToItsLast() public view {
        bytes memory route = TradeCalls.path(Base.AAPL, 10, Base.USDC, 50, Base.CBBTC, 10, Base.MSTR);

        (bool ok, Swap memory leg) = calls.path(path(route, account, 7e8, 1), account);

        assertTrue(ok);
        assertEq(abi.encode(leg), abi.encode(Swap(Base.AAPL, 7e8, Base.MSTR)));
    }

    function test_aFourHopPathFails() public view {
        bytes memory route = abi.encodePacked(
            TradeCalls.path(Base.AAPL, 10, Base.USDC, 50, Base.CBBTC, 10, Base.MSTR), int24(10), Base.USDC
        );

        assertPathRefused(path(route, account, 7e8, 1));
    }

    function test_aPathVisitingATokenTwiceFails() public view {
        assertPathRefused(path(TradeCalls.path(Base.USDC, 10, Base.NVDA, 10, Base.USDC), account, 1e8, 1));
    }

    function test_aPathThroughAnUnlistedPoolFails() public view {
        assertPathRefused(path(TradeCalls.path(Base.USDC, 50, Base.CBBTC, 10, Base.NVDA), account, 1e8, 1));
    }

    function test_aPathWithAPartialHopFails() public view {
        assertPathRefused(path(abi.encodePacked(TradeCalls.path(Base.USDC, 10, Base.NVDA), bytes1(0)), account, 1e8, 1));
    }

    function test_aPathOfOneTokenFails() public view {
        assertPathRefused(path(abi.encodePacked(Base.USDC), account, 1e8, 1));
    }

    function test_aPathPayingAnotherAccountFails() public {
        assertPathRefused(path(TradeCalls.path(Base.USDC, 10, Base.NVDA), makeAddr("someone"), 1e8, 1));
    }

    function test_aPathWithNoMinimumFails() public view {
        assertPathRefused(path(TradeCalls.path(Base.USDC, 10, Base.NVDA), account, 1e8, 0));
    }

    function test_aPathOfNothingFails() public view {
        assertPathRefused(path(TradeCalls.path(Base.USDC, 10, Base.NVDA), account, 0, 1));
    }

    function test_aPathOffsetPastTheDataFails() public view {
        bytes memory data = path(TradeCalls.path(Base.USDC, 10, Base.NVDA), account, 1e8, 1);
        assembly ("memory-safe") {
            // The parameters tuple's first head word: the path's offset.
            mstore(add(add(data, 0x20), 36), 0xffffff)
        }

        assertPathRefused(data);
    }

    function single(
        address tokenIn,
        address tokenOut,
        int24 tickSpacing,
        address recipient,
        uint256 amountIn,
        uint256 minOut
    ) internal pure returns (bytes memory) {
        return TradeCalls.exactInputSingle(
            Base.METADEX_ROUTER, tokenIn, tokenOut, tickSpacing, recipient, amountIn, minOut
        )
        .data;
    }

    function path(bytes memory route, address recipient, uint256 amountIn, uint256 minOut)
        internal
        pure
        returns (bytes memory)
    {
        return TradeCalls.exactInput(Base.METADEX_ROUTER, route, recipient, amountIn, minOut).data;
    }

    function assertSingleRefused(bytes memory data) internal view {
        (bool ok,) = calls.single(data, account);
        assertFalse(ok);
    }

    function assertPathRefused(bytes memory data) internal view {
        (bool ok,) = calls.path(data, account);
        assertFalse(ok);
    }
}
