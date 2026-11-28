// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {PaperListing} from "../../../script/config/PaperListing.sol";
import {PaperFeed} from "../../../src/paper/PaperFeed.sol";
import {PaperPool} from "../../../src/paper/PaperPool.sol";
import {PaperTest} from "../../utils/PaperTest.sol";

/// @notice A paper pool fills at one feed over the other, less its 0.03% fee and its size impact.
contract PaperPoolTest is PaperTest {
    function test_aStockBoughtWithUsdcFillsAtItsFeedLessTheFee() public view {
        // $1,000 of NVDA at $100: 10 shares less 0.03%, and no impact under $50,000.
        assertEq(usdcPool(NVDA).quote(paper.usdc, 1000e6), 9.997e8);
    }

    function test_aStockBoughtWithWethFillsAtOneFeedOverTheOther() public view {
        // One WETH at $3,000 for NVDA at $100: 30 shares less 0.03%.
        PaperPool pool = PaperPool(factory().getPool(paper.weth, stock(NVDA), PaperListing.STOCK_WETH_SPACING));

        assertEq(pool.quote(paper.weth, 1e18), 29.991e8);
    }

    function test_theSlopeTakesItsBasisPointsPerTenThousandDollars() public view {
        // $100,000 of NVDA: 1,000 shares less 0.03% and 20 bps.
        assertEq(usdcPool(NVDA).quote(paper.usdc, 100_000e6), 997.7006e8);
    }

    function test_aStalePriceIsRefused() public {
        vm.warp(NOW + 5 days + 1);

        vm.expectRevert(PaperPool.StalePrice.selector);
        usdcPool(NVDA).quote(paper.usdc, 1000e6);
    }

    function test_aTokenNotInThePoolIsRefused() public {
        vm.expectRevert(PaperPool.UnknownToken.selector);
        usdcPool(NVDA).quote(paper.weth, 1e18);
    }

    function test_aSwapPaysWhatArrivedAndMintsWhatThePoolLacks() public {
        PaperPool pool = usdcPool(NVDA);
        vm.prank(trader);
        (bool ok,) = paper.usdc.call(abi.encodeWithSignature("transfer(address,uint256)", address(pool), 1000e6));
        assertTrue(ok);

        uint256 out = pool.swap(trader, paper.usdc);

        assertEq(out, 9.997e8);
        assertEq(balanceOf(stock(NVDA), trader), 9.997e8);
    }

    function test_aSwapWithNothingArrivedIsRefused() public {
        vm.expectRevert(PaperPool.NothingToSwap.selector);
        usdcPool(NVDA).swap(trader, paper.usdc);
    }

    function test_theFeedsMoveThePrice() public {
        vm.prank(paper.feedWriter);
        PaperFeed(paper.stocks[NVDA].feed).write(200e8);

        assertEq(usdcPool(NVDA).quote(paper.usdc, 1000e6), 4.9985e8);
    }

    function usdcPool(uint256 index) internal view returns (PaperPool) {
        return PaperPool(paper.stocks[index].pool);
    }
}

/// @notice With Base's measured depth, a pool runs out like Base's: past its range, the rest fills at half price.
contract PaperPoolMeasuredDepthTest is PaperTest {
    function measuredDepth() internal pure override returns (bool) {
        return true;
    }

    function test_pastItsRangeTheRestFillsAtHalfPrice() public view {
        // $200,000 of MSTR at $300, in range to $180,000: 666.67 shares, the last $20,000's half lost (3,333,333,333),
        // then 0.03% and 26 bps per $10,000 (520 bps).
        assertEq(PaperPool(paper.stocks[MSTR].pool).quote(paper.usdc, 200_000e6), 60_021_987_999);
    }

    function test_withinItsRangeOnlyTheSlopeApplies() public view {
        // $10,000 of MSTR: 33.33 shares, less 0.03% and 26 bps.
        assertEq(PaperPool(paper.stocks[MSTR].pool).quote(paper.usdc, 10_000e6), 3_323_669_266);
    }
}
