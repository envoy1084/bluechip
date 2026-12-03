// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {PaperListing} from "../../../script/config/PaperListing.sol";
import {MintableToken} from "../../../src/paper/MintableToken.sol";
import {PaperAggregator} from "../../../src/paper/PaperAggregator.sol";
import {PaperPaths} from "../../../src/paper/PaperPaths.sol";
import {Swap} from "../../../src/venues/calls/CallArgs.sol";
import {CallsHarness} from "../../utils/CallsHarness.sol";
import {PaperTest} from "../../utils/PaperTest.sol";
import {TradeCalls} from "../../utils/TradeCalls.sol";
import {IKyberRouter} from "../../utils/Venues.sol";

/// @notice Paper's Kyber: Kyber's `swap` calldata, its route the legs bluechip's planner chose.
contract PaperAggregatorTest is PaperTest {
    function setUp() public override {
        super.setUp();
        vm.prank(trader);
        MintableToken(paper.usdc).approve(paper.aggregator, type(uint256).max);
    }

    function test_aSplitRoutePaysTheReceiverEveryLegsOutput() public {
        // $6,000 straight to NVDA and $4,000 through WETH.
        bytes memory data = swapData(description(10_000e6, 1), splitLegs());

        call(data);

        assertEq(balanceOf(stock(NVDA), trader), 9_995_200_539);
        assertEq(balanceOf(paper.usdc, trader), 90_000e6);
    }

    function test_aReceiverOfZeroIsTheCaller() public {
        IKyberRouter.SwapDescriptionV2 memory desc = description(10_000e6, 1);
        desc.dstReceiver = address(0);

        call(swapData(desc, splitLegs()));

        assertEq(balanceOf(stock(NVDA), trader), 9_995_200_539);
    }

    function test_lessThanTheMinimumReturnIsRefusedAsKyberDoes() public {
        bytes memory data = swapData(description(10_000e6, 9_995_200_540), splitLegs());

        vm.expectRevert(bytes("Return amount is not enough"));
        call(data);
    }

    function test_legsTakingOtherThanTheAmountAreRefused() public {
        bytes memory data = swapData(description(10_001e6, 1), splitLegs());

        vm.expectRevert(PaperAggregator.InvalidRoute.selector);
        call(data);
    }

    function test_aLegEndingAtAnotherTokenIsRefused() public {
        PaperPaths.Leg[] memory legs = new PaperPaths.Leg[](1);
        legs[0] = leg(path(paper.usdc, PaperListing.STOCK_USDC_SPACING, stock(AAPL)), 10_000e6);

        vm.expectRevert(PaperAggregator.InvalidRoute.selector);
        call(swapData(description(10_000e6, 1), legs));
    }

    function test_aFeeIsRefused() public {
        IKyberRouter.SwapDescriptionV2 memory desc = description(10_000e6, 1);
        desc.feeReceivers = new address[](1);
        desc.feeAmounts = new uint256[](1);

        vm.expectRevert(PaperAggregator.Unsupported.selector);
        call(swapData(desc, splitLegs()));
    }

    function test_aFlagTheRouterActsOnIsRefused() public {
        IKyberRouter.SwapDescriptionV2 memory desc = description(10_000e6, 1);
        desc.flags = 0x200 | 0x01;

        vm.expectRevert(PaperAggregator.Unsupported.selector);
        call(swapData(desc, splitLegs()));
    }

    function test_itsCalldataReadsAsKybersDoesForTheAgentsCheck() public {
        CallsHarness calls = new CallsHarness();

        (bool ok, Swap memory read) = calls.kyber(swapData(description(10_000e6, 1), splitLegs()), trader);

        assertTrue(ok);
        assertEq(abi.encode(read), abi.encode(Swap(paper.usdc, 10_000e6, stock(NVDA))));
    }

    function splitLegs() internal view returns (PaperPaths.Leg[] memory legs) {
        legs = new PaperPaths.Leg[](2);
        legs[0] = leg(path(paper.usdc, PaperListing.STOCK_USDC_SPACING, stock(NVDA)), 6000e6);
        legs[1] = leg(
            path(paper.usdc, PaperListing.USDC_WETH_SPACING, paper.weth, PaperListing.STOCK_WETH_SPACING, stock(NVDA)),
            4000e6
        );
    }

    function description(uint256 amount, uint256 minReturn)
        internal
        view
        returns (IKyberRouter.SwapDescriptionV2 memory)
    {
        return TradeCalls.kyberDescription(paper.usdc, stock(NVDA), trader, amount, minReturn);
    }

    function swapData(IKyberRouter.SwapDescriptionV2 memory desc, PaperPaths.Leg[] memory legs)
        internal
        view
        returns (bytes memory)
    {
        return TradeCalls.paperKyberSwap(paper.aggregator, desc, legs).data;
    }

    /// @dev The trader's swap, the next call.
    function call(bytes memory data) internal {
        vm.prank(trader);
        (bool ok, bytes memory result) = paper.aggregator.call(data);
        if (!ok) {
            assembly ("memory-safe") {
                revert(add(result, 0x20), mload(result))
            }
        }
    }
}
