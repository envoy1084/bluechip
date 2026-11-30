// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {PaperListing} from "../../../script/config/PaperListing.sol";
import {MintableToken} from "../../../src/paper/MintableToken.sol";
import {PaperPaths} from "../../../src/paper/PaperPaths.sol";
import {PaperQuoter} from "../../../src/paper/PaperQuoter.sol";
import {PaperRouter} from "../../../src/paper/PaperRouter.sol";
import {PaperTest} from "../../utils/PaperTest.sol";

/// @notice Paper's router takes Slipstream's calls: one pool, or a path of up to three hops whose pools pay each other.
contract PaperRouterTest is PaperTest {
    int24 internal constant STOCK = PaperListing.STOCK_USDC_SPACING;
    int24 internal constant HOP = PaperListing.USDC_CBBTC_SPACING;

    function test_aSinglePoolBuyFills() public {
        PaperRouter.ExactInputSingleParams memory params =
            PaperRouter.ExactInputSingleParams(paper.usdc, stock(NVDA), STOCK, trader, NOW, 1000e6, 1, 0);

        vm.startPrank(trader);
        MintableToken(paper.usdc).approve(paper.router, 1000e6);
        uint256 out = PaperRouter(paper.router).exactInputSingle(params);
        vm.stopPrank();

        assertEq(out, 9.997e8);
        assertEq(balanceOf(stock(NVDA), trader), 9.997e8);
    }

    function test_aBuyThroughCbBtcFillsAtBothHops() public {
        bytes memory route = path(paper.usdc, HOP, paper.cbBtc, PaperListing.STOCK_CBBTC_SPACING, stock(MSTR));

        uint256 out = exactInput(route, paper.usdc, 1000e6, 1);

        assertEq(out, 333_133_130);
        assertEq(balanceOf(paper.cbBtc, trader), 0, "cbBTC only passed through");
    }

    function test_aSwitchThroughUsdcLeavesNoUsdc() public {
        MintableToken(stock(AAPL)).mint(trader, 1e8);
        bytes memory route = path(stock(AAPL), STOCK, paper.usdc, STOCK, stock(NVDA));

        uint256 out = exactInput(route, stock(AAPL), 1e8, 1);

        assertEq(out, 199_880_018);
        assertEq(balanceOf(paper.usdc, trader), 100_000e6, "USDC only passed through");
    }

    function test_aPathOfThreeHopsFills() public {
        MintableToken(stock(GOOGL)).mint(trader, 1e8);
        bytes memory route = abi.encodePacked(
            stock(GOOGL),
            PaperListing.STOCK_WETH_SPACING,
            paper.weth,
            PaperListing.USDC_WETH_SPACING,
            paper.usdc,
            STOCK,
            stock(NVDA)
        );

        assertEq(exactInput(route, stock(GOOGL), 1e8, 1), 99_910_025);
    }

    function test_aPathOfFourHopsIsRefused() public {
        bytes memory route =
            abi.encodePacked(paper.usdc, STOCK, stock(NVDA), STOCK, paper.usdc, STOCK, stock(AAPL), STOCK, paper.usdc);

        vm.expectRevert(PaperPaths.InvalidPath.selector);
        this.exactInputAsTrader(route, paper.usdc, 1000e6, 1);
    }

    function test_aPathOfAnotherLengthIsRefused() public {
        bytes memory route = abi.encodePacked(path(paper.usdc, STOCK, stock(NVDA)), bytes1(0));

        vm.expectRevert(PaperPaths.InvalidPath.selector);
        this.exactInputAsTrader(route, paper.usdc, 1000e6, 1);
    }

    function test_aHopWithoutAPoolIsRefused() public {
        bytes memory route = path(paper.usdc, HOP, stock(NVDA));

        vm.expectRevert(PaperPaths.UnknownPool.selector);
        this.exactInputAsTrader(route, paper.usdc, 1000e6, 1);
    }

    function test_lessThanTheMinimumIsRefusedAsSlipstreamDoes() public {
        bytes memory route = path(paper.usdc, STOCK, stock(NVDA));

        vm.expectRevert(bytes("Too little received"));
        this.exactInputAsTrader(route, paper.usdc, 1000e6, 9.997e8 + 1);
    }

    function test_theQuoterQuotesAPathAsItFills() public view {
        bytes memory route = path(paper.usdc, HOP, paper.cbBtc, PaperListing.STOCK_CBBTC_SPACING, stock(MSTR));

        assertEq(PaperQuoter(paper.quoter).quoteExactInput(route, 1000e6), 333_133_130);
    }

    function exactInputAsTrader(bytes memory route, address tokenIn, uint256 amountIn, uint256 minOut)
        external
        returns (uint256)
    {
        return exactInput(route, tokenIn, amountIn, minOut);
    }

    function exactInput(bytes memory route, address tokenIn, uint256 amountIn, uint256 minOut)
        internal
        returns (uint256 out)
    {
        vm.startPrank(trader);
        MintableToken(tokenIn).approve(paper.router, amountIn);
        out = PaperRouter(paper.router).exactInput(PaperRouter.ExactInputParams(route, trader, NOW, amountIn, minOut));
        vm.stopPrank();
    }
}
