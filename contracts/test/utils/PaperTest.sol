// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {Test} from "forge-std/Test.sol";
import {LibString} from "solady/utils/LibString.sol";

import {Contracts} from "../../script/config/Contracts.sol";
import {PaperListing} from "../../script/config/PaperListing.sol";
import {PaperAddresses, PaperExchange, PaperStock, SeedPrices} from "../../script/lib/PaperExchange.sol";
import {Catalog} from "../../src/core/libraries/Catalog.sol";
import {MintableToken} from "../../src/paper/MintableToken.sol";
import {PaperFactory} from "../../src/paper/PaperFactory.sol";
import {PaperPaths} from "../../src/paper/PaperPaths.sol";
import {SlipstreamCalls} from "../../src/venues/calls/SlipstreamCalls.sol";

/// @notice Paper's exchange as `PaperDeploy.s.sol` deploys it, with the test as its operator and round prices: every
/// stock $100 but AAPL ($200) and MSTR ($300), ETH $3,000, cbBTC $90,000; default depth (2 bps per $10,000). A
/// trader holds $100,000 of Test USDC.
abstract contract PaperTest is Test {
    /// @dev Monday 2026-11-30 13:20 UTC.
    uint256 internal constant NOW = 1_796_040_000;
    /// @dev Positions in `PaperListing.stocks()`.
    uint256 internal constant AAPL = 0;
    uint256 internal constant GOOGL = 4;
    uint256 internal constant MSTR = 8;
    uint256 internal constant NVDA = 9;

    PaperAddresses internal paper;
    address internal trader = makeAddr("trader");

    function setUp() public virtual {
        vm.warp(NOW);
        paper = PaperExchange.deploy(address(this), prices(), measuredDepth());
        MintableToken(paper.usdc).mint(trader, 100_000e6);
    }

    function measuredDepth() internal pure virtual returns (bool) {
        return false;
    }

    function prices() internal pure returns (SeedPrices memory seeds) {
        seeds.stocks = new int256[](13);
        for (uint256 i = 0; i < seeds.stocks.length; ++i) {
            seeds.stocks[i] = 100e8;
        }
        seeds.stocks[AAPL] = 200e8;
        seeds.stocks[MSTR] = 300e8;
        seeds.eth = 3000e8;
        seeds.cbBtc = 90_000e8;
    }

    function stock(uint256 index) internal view returns (address) {
        return paper.stocks[index].token;
    }

    function factory() internal view returns (PaperFactory) {
        return PaperFactory(paper.factory);
    }

    function path(address a, int24 ab, address b) internal pure returns (bytes memory) {
        return abi.encodePacked(a, ab, b);
    }

    function path(address a, int24 ab, address b, int24 bc, address c) internal pure returns (bytes memory) {
        return abi.encodePacked(a, ab, b, bc, c);
    }

    function leg(bytes memory route, uint256 amountIn) internal pure returns (PaperPaths.Leg memory) {
        return PaperPaths.Leg(route, amountIn);
    }

    function balanceOf(address token, address owner) internal view returns (uint256) {
        return MintableToken(token).balanceOf(owner);
    }

    /// @notice A catalog of paper's exchange for these tests: Test USDC; every paper stock, a US equity on its paper
    /// feed, in `PaperListing` order; the router as a Slipstream venue over every pool paper lists (single pools and
    /// paths), the Kyber copy and the 0x copy, read by `adapters` (Slipstream's, Kyber's, 0x's). Paper's real catalog
    /// is built by `packages/chain` from its deployment.
    function paperCatalog(address[3] memory adapters) internal view returns (Catalog.Init memory init) {
        init.version = Catalog.VERSION;
        init.cash = paper.usdc;
        init.sequencerFeed = paper.sequencerFeed;
        init.sequencerGrace = uint32(Contracts.SEQUENCER_GRACE);
        init.assets = new Catalog.Asset[](paper.stocks.length);
        bytes memory pools = abi.encodePacked(
            SlipstreamCalls.poolKey(paper.usdc, paper.weth, PaperListing.USDC_WETH_SPACING),
            SlipstreamCalls.poolKey(paper.usdc, paper.cbBtc, PaperListing.USDC_CBBTC_SPACING)
        );
        for (uint256 i; i < paper.stocks.length; ++i) {
            PaperStock memory listed = paper.stocks[i];
            init.assets[i] =
                Catalog.Asset(listed.token, Catalog.Price(Catalog.CHAINLINK, Catalog.US_EQUITY, listed.feed), 0);
            pools = abi.encodePacked(
                pools, SlipstreamCalls.poolKey(paper.usdc, listed.token, PaperListing.STOCK_USDC_SPACING)
            );
            if (_isListed(PaperListing.wethPaired(), listed.symbol)) {
                pools = abi.encodePacked(
                    pools, SlipstreamCalls.poolKey(paper.weth, listed.token, PaperListing.STOCK_WETH_SPACING)
                );
            }
            if (_isListed(PaperListing.cbBtcPaired(), listed.symbol)) {
                pools = abi.encodePacked(
                    pools, SlipstreamCalls.poolKey(paper.cbBtc, listed.token, PaperListing.STOCK_CBBTC_SPACING)
                );
            }
        }
        init.venues = new Catalog.Venue[](3);
        init.venues[0] = Catalog.Venue(adapters[0], paper.router, abi.encodePacked(uint8(3), pools));
        init.venues[1] = Catalog.Venue(adapters[1], paper.aggregator, "");
        init.venues[2] = Catalog.Venue(adapters[2], paper.allowanceHolder, abi.encodePacked(paper.settler));
    }

    function _isListed(string[] memory symbols, string memory symbol) private pure returns (bool) {
        for (uint256 i; i < symbols.length; ++i) {
            if (LibString.eq(symbols[i], symbol)) return true;
        }
        return false;
    }
}
