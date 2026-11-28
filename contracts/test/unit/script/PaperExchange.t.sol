// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {VmSafe} from "forge-std/Vm.sol";

import {PaperListing} from "../../../script/config/PaperListing.sol";
import {PaperAddresses, PaperExchange, SeedPrices} from "../../../script/lib/PaperExchange.sol";
import {MintableToken} from "../../../src/paper/MintableToken.sol";
import {PaperFeed} from "../../../src/paper/PaperFeed.sol";
import {PaperPool} from "../../../src/paper/PaperPool.sol";
import {PaperTest} from "../../utils/PaperTest.sol";

/// @notice `PaperDeploy.s.sol`'s exchange: where `predict` says, with every pool it lists, run again without change.
contract PaperExchangeTest is PaperTest {
    function test_everyContractIsWherePredictSays() public view {
        PaperAddresses memory predicted = PaperExchange.predict(address(this));

        assertEq(
            abi.encode(predicted.usdc, predicted.router, predicted.aggregator, predicted.settler),
            abi.encode(paper.usdc, paper.router, paper.aggregator, paper.settler)
        );
        for (uint256 i = 0; i < paper.stocks.length; ++i) {
            assertEq(predicted.stocks[i].token, paper.stocks[i].token, paper.stocks[i].symbol);
            assertEq(predicted.stocks[i].feed, paper.stocks[i].feed, paper.stocks[i].symbol);
        }
    }

    function test_everyListedPoolExistsAndMayMintBothTokens() public view {
        address[5] memory hops = [
            factory().getPool(paper.usdc, paper.weth, PaperListing.USDC_WETH_SPACING),
            factory().getPool(paper.usdc, paper.cbBtc, PaperListing.USDC_CBBTC_SPACING),
            factory().getPool(stock(NVDA), paper.weth, PaperListing.STOCK_WETH_SPACING),
            factory().getPool(stock(GOOGL), paper.weth, PaperListing.STOCK_WETH_SPACING),
            factory().getPool(stock(MSTR), paper.cbBtc, PaperListing.STOCK_CBBTC_SPACING)
        ];
        for (uint256 i = 0; i < hops.length; ++i) {
            PaperPool pool = PaperPool(hops[i]);
            assertTrue(MintableToken(pool.token0()).isMinter(address(pool)), "token0 mints");
            assertTrue(MintableToken(pool.token1()).isMinter(address(pool)), "token1 mints");
        }
        for (uint256 i = 0; i < paper.stocks.length; ++i) {
            assertTrue(MintableToken(paper.stocks[i].token).isMinter(paper.stocks[i].pool), paper.stocks[i].symbol);
        }
    }

    function test_aSecondRunCreatesNothingAndKeepsThePrices() public {
        SeedPrices memory others = prices();
        others.stocks[NVDA] = 1e8;

        vm.startStateDiffRecording();
        PaperExchange.deploy(address(this), others, false);
        VmSafe.AccountAccess[] memory accesses = vm.stopAndReturnStateDiff();

        for (uint256 i = 0; i < accesses.length; ++i) {
            assertTrue(accesses[i].kind != VmSafe.AccountAccessKind.Create, "no contract created");
        }
        (, int256 answer,,,) = PaperFeed(paper.stocks[NVDA].feed).latestRoundData();
        assertEq(answer, 100e8, "the price written first");
    }

    function test_theDefaultDepthNeverRunsOut() public view {
        PaperPool.Depth memory depth = PaperPool(paper.stocks[MSTR].pool).depth();

        assertEq(abi.encode(depth), abi.encode(PaperPool.Depth(2, 0)));
    }

    function test_anotherOperatorGetsAnotherExchange() public {
        assertTrue(PaperExchange.predict(makeAddr("another operator")).usdc != paper.usdc);
    }
}
