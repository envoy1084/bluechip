// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {LibString} from "solady/utils/LibString.sol";

import {Catalogs} from "../../src/Catalogs.sol";
import {Catalog} from "../../src/lib/Catalog.sol";
import {SlipstreamCalls} from "../../src/lib/calls/SlipstreamCalls.sol";
import {MintableToken} from "../../src/paper/MintableToken.sol";
import {PaperFactory} from "../../src/paper/PaperFactory.sol";
import {PaperFeed} from "../../src/paper/PaperFeed.sol";
import {PaperFeedWriter} from "../../src/paper/PaperFeedWriter.sol";
import {PaperPool} from "../../src/paper/PaperPool.sol";
import {ContractSpec, Contracts, Network} from "../config/Contracts.sol";
import {ListedStock, PaperListing} from "../config/PaperListing.sol";

/// @notice Paper's first prices, at the feeds' 8 decimals: each listed stock's in `PaperListing.stocks()` order, then
/// ETH's and cbBTC's.
struct SeedPrices {
    int256[] stocks;
    int256 eth;
    int256 cbBtc;
}

/// @notice A paper stock: its token, its feed and its pool against Test USDC.
struct PaperStock {
    string symbol;
    address token;
    address feed;
    address pool;
}

/// @notice Every address of paper's exchange, as `packages/chain`'s Sepolia deployment exports them.
struct PaperAddresses {
    address usdc;
    address weth;
    address cbBtc;
    address feedWriter;
    address sequencerFeed;
    address ethFeed;
    address cbBtcFeed;
    address factory;
    address router;
    address quoter;
    address aggregator;
    address allowanceHolder;
    address settler;
    PaperStock[] stocks;
}

/// @notice Paper money's exchange on Base Sepolia, owned by bluechip's operator: test tokens, paper feeds, Slipstream's
/// interfaces (factory, router, quoter, pools), a Kyber copy and a 0x copy. Every contract goes through the
/// deterministic deployer and every setting is checked first, so a run finds what an earlier one placed and only adds
/// what's missing.
/// @dev Called inside a broadcast by `PaperDeploy.s.sol`, and directly by tests (with the test as the operator).
library PaperExchange {
    /// @notice Where every contract of paper's exchange goes for `operator`, before any is deployed (pools are the
    /// factory's, so zero here).
    function predict(address operator) internal view returns (PaperAddresses memory paper) {
        paper = _addresses(specs(operator));
    }

    /// @notice Paper's catalog as `Catalogs` publishes it (`abi.encode(Catalog.Init)`), over bluechip's adapters.
    function catalogData(PaperAddresses memory paper) internal view returns (bytes memory) {
        ContractSpec[] memory bluechip = Contracts.all();
        address[3] memory adapters =
            [Contracts.addressOf(bluechip[3]), Contracts.addressOf(bluechip[4]), Contracts.addressOf(bluechip[5])];
        return abi.encode(catalog(paper, adapters));
    }

    /// @notice Where paper's catalog is published, or 0 before it is (or before its tokens and `Catalogs` exist).
    function publishedCatalog(PaperAddresses memory paper) internal view returns (address) {
        Catalogs catalogs = Catalogs(Contracts.addressOf(Contracts.all()[0]));
        if (address(catalogs).code.length == 0 || paper.usdc.code.length == 0) return address(0);
        address catalogAddress = catalogs.addressOf(catalogData(paper));
        return catalogs.isCatalog(catalogAddress) ? catalogAddress : address(0);
    }

    /// @notice Paper's catalog: Test USDC; every paper stock, a US equity on its paper feed, in `PaperListing` order;
    /// the router as a Slipstream venue over every pool paper lists (single pools and paths), the Kyber copy and the
    /// 0x copy, read by `adapters` (Slipstream's, Kyber's, 0x's).
    function catalog(PaperAddresses memory paper, address[3] memory adapters)
        internal
        pure
        returns (Catalog.Init memory init)
    {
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
                Catalog.Asset(listed.token, Catalog.Price(Catalog.CHAINLINK, Catalog.US_EQUITY, listed.feed));
            pools = abi.encodePacked(
                pools, SlipstreamCalls.poolKey(paper.usdc, listed.token, PaperListing.STOCK_USDC_SPACING)
            );
            if (_listed(PaperListing.wethPaired(), listed.symbol)) {
                pools = abi.encodePacked(
                    pools, SlipstreamCalls.poolKey(paper.weth, listed.token, PaperListing.STOCK_WETH_SPACING)
                );
            }
            if (_listed(PaperListing.cbBtcPaired(), listed.symbol)) {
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

    /// @notice Paper's network: its USDC and its sequencer stub, which its catalog is built over.
    function network(address operator) internal view returns (Network memory) {
        PaperAddresses memory paper = predict(operator);
        return Network(Contracts.BASE_SEPOLIA, paper.usdc, paper.sequencerFeed, Contracts.SEQUENCER_GRACE);
    }

    /// @notice Deploys (or finds) the exchange for `operator`, seeding feeds that were never written with `prices`, and
    /// giving each stock's USDC pool Base's measured depth when `measuredDepth`.
    function deploy(address operator, SeedPrices memory prices, bool measuredDepth)
        internal
        returns (PaperAddresses memory paper)
    {
        ContractSpec[] memory list = specs(operator);
        for (uint256 i = 0; i < list.length; ++i) {
            Contracts.deploy(list[i]);
        }
        paper = _addresses(list);

        _seed(paper, prices);

        ListedStock[] memory listed = PaperListing.stocks();
        PaperFactory factory = PaperFactory(paper.factory);
        for (uint256 i = 0; i < listed.length; ++i) {
            PaperPool.Depth memory depth = measuredDepth ? listed[i].measuredDepth : PaperListing.defaultDepth();
            paper.stocks[i].pool = _pool(
                factory,
                paper.stocks[i].token,
                paper.stocks[i].feed,
                paper.usdc,
                address(0),
                PaperListing.STOCK_USDC_SPACING,
                depth
            );
        }
        _pool(
            factory,
            paper.usdc,
            address(0),
            paper.weth,
            paper.ethFeed,
            PaperListing.USDC_WETH_SPACING,
            PaperListing.defaultDepth()
        );
        _pool(
            factory,
            paper.usdc,
            address(0),
            paper.cbBtc,
            paper.cbBtcFeed,
            PaperListing.USDC_CBBTC_SPACING,
            PaperListing.defaultDepth()
        );
        _pairs(factory, paper, PaperListing.wethPaired(), paper.weth, paper.ethFeed, PaperListing.STOCK_WETH_SPACING);
        _pairs(
            factory, paper, PaperListing.cbBtcPaired(), paper.cbBtc, paper.cbBtcFeed, PaperListing.STOCK_CBBTC_SPACING
        );
    }

    /// @notice Every contract the exchange deploys through the deterministic deployer, in deployment order: tokens, the
    /// feed writer and sequencer stub, the venues, ETH's and cbBTC's feeds, then each stock's token and feed. Pools are
    /// the factory's.
    function specs(address operator) internal view returns (ContractSpec[] memory list) {
        ListedStock[] memory listed = PaperListing.stocks();
        list = new ContractSpec[](13 + 2 * listed.length);

        bytes memory owned = abi.encode(operator);
        list[0] = ContractSpec("bluechip.paper.test-usdc.v1", "TestUsdc.sol:TestUsdc", owned);
        list[1] = ContractSpec("bluechip.paper.test-weth.v1", "TestWeth.sol:TestWeth", owned);
        list[2] = ContractSpec("bluechip.paper.test-cbbtc.v1", "TestCbBtc.sol:TestCbBtc", owned);
        list[3] = ContractSpec("bluechip.paper.feed-writer.v1", "PaperFeedWriter.sol:PaperFeedWriter", owned);
        list[4] =
            ContractSpec("bluechip.paper.sequencer-uptime-stub.v1", "SequencerUptimeStub.sol:SequencerUptimeStub", "");
        address usdc = Contracts.addressOf(list[0]);
        address writer = Contracts.addressOf(list[3]);

        list[5] = ContractSpec("bluechip.paper.factory.v1", "PaperFactory.sol:PaperFactory", abi.encode(operator, usdc));
        bytes memory overFactory = abi.encode(Contracts.addressOf(list[5]));
        list[6] = ContractSpec("bluechip.paper.router.v1", "PaperRouter.sol:PaperRouter", overFactory);
        list[7] = ContractSpec("bluechip.paper.quoter.v1", "PaperQuoter.sol:PaperQuoter", overFactory);
        list[8] = ContractSpec("bluechip.paper.aggregator.v1", "PaperAggregator.sol:PaperAggregator", overFactory);
        list[9] =
            ContractSpec("bluechip.paper.allowance-holder.v1", "PaperAllowanceHolder.sol:PaperAllowanceHolder", "");
        list[10] = ContractSpec(
            "bluechip.paper.settler.v1",
            "PaperSettler.sol:PaperSettler",
            abi.encode(Contracts.addressOf(list[5]), Contracts.addressOf(list[9]))
        );
        list[11] =
            ContractSpec("bluechip.paper.feed.eth.v1", "PaperFeed.sol:PaperFeed", abi.encode(writer, "ETH / USD"));
        list[12] =
            ContractSpec("bluechip.paper.feed.cbbtc.v1", "PaperFeed.sol:PaperFeed", abi.encode(writer, "cbBTC / USD"));

        for (uint256 i = 0; i < listed.length; ++i) {
            string memory slug = LibString.lower(listed[i].symbol);
            list[13 + 2 * i] = ContractSpec(
                string.concat("bluechip.paper.stock.", slug, ".v1"),
                "TestStock.sol:TestStock",
                abi.encode(operator, listed[i].name, listed[i].symbol)
            );
            list[14 + 2 * i] = ContractSpec(
                string.concat("bluechip.paper.feed.", slug, ".v1"),
                "PaperFeed.sol:PaperFeed",
                abi.encode(writer, string.concat(listed[i].symbol, " / USD"))
            );
        }
    }

    function _addresses(ContractSpec[] memory list) private view returns (PaperAddresses memory paper) {
        paper.usdc = Contracts.addressOf(list[0]);
        paper.weth = Contracts.addressOf(list[1]);
        paper.cbBtc = Contracts.addressOf(list[2]);
        paper.feedWriter = Contracts.addressOf(list[3]);
        paper.sequencerFeed = Contracts.addressOf(list[4]);
        paper.factory = Contracts.addressOf(list[5]);
        paper.router = Contracts.addressOf(list[6]);
        paper.quoter = Contracts.addressOf(list[7]);
        paper.aggregator = Contracts.addressOf(list[8]);
        paper.allowanceHolder = Contracts.addressOf(list[9]);
        paper.settler = Contracts.addressOf(list[10]);
        paper.ethFeed = Contracts.addressOf(list[11]);
        paper.cbBtcFeed = Contracts.addressOf(list[12]);

        ListedStock[] memory listed = PaperListing.stocks();
        paper.stocks = new PaperStock[](listed.length);
        for (uint256 i = 0; i < listed.length; ++i) {
            paper.stocks[i] = PaperStock(
                listed[i].symbol,
                Contracts.addressOf(list[13 + 2 * i]),
                Contracts.addressOf(list[14 + 2 * i]),
                address(0)
            );
        }
    }

    /// @dev Writes `prices` to every feed never written (round 0), in one push.
    function _listed(string[] memory symbols, string memory symbol) private pure returns (bool) {
        for (uint256 i; i < symbols.length; ++i) {
            if (LibString.eq(symbols[i], symbol)) return true;
        }
        return false;
    }

    function _seed(PaperAddresses memory paper, SeedPrices memory prices) private {
        uint256 count = paper.stocks.length + 2;
        PaperFeed[] memory feeds = new PaperFeed[](count);
        int256[] memory answers = new int256[](count);
        uint256 unseeded = 0;
        for (uint256 i = 0; i < count; ++i) {
            address feed = i < paper.stocks.length
                ? paper.stocks[i].feed
                : i == paper.stocks.length ? paper.ethFeed : paper.cbBtcFeed;
            int256 answer =
                i < paper.stocks.length ? prices.stocks[i] : i == paper.stocks.length ? prices.eth : prices.cbBtc;
            // forge-lint: disable-next-line(unused-return)
            (uint80 round,,,,) = PaperFeed(feed).latestRoundData();
            if (round != 0) continue;
            feeds[unseeded] = PaperFeed(feed);
            answers[unseeded++] = answer;
        }
        if (unseeded == 0) return;

        assembly ("memory-safe") {
            mstore(feeds, unseeded)
            mstore(answers, unseeded)
        }
        PaperFeedWriter(paper.feedWriter).push(feeds, answers);
    }

    /// @dev The pool of `tokenA` and `tokenB`, created if missing, with both tokens letting it mint.
    function _pool(
        PaperFactory factory,
        address tokenA,
        address feedA,
        address tokenB,
        address feedB,
        int24 spacing,
        PaperPool.Depth memory depth
    ) private returns (address pool) {
        pool = factory.getPool(tokenA, tokenB, spacing);
        if (pool == address(0)) {
            pool = factory.createPool(tokenA, feedA, tokenB, feedB, spacing, PaperListing.FEE_PIPS, depth);
        }
        if (!MintableToken(tokenA).isMinter(pool)) MintableToken(tokenA).setMinter(pool, true);
        if (!MintableToken(tokenB).isMinter(pool)) MintableToken(tokenB).setMinter(pool, true);
    }

    /// @dev A pool of each stock in `symbols` against `hop`.
    function _pairs(
        PaperFactory factory,
        PaperAddresses memory paper,
        string[] memory symbols,
        address hop,
        address hopFeed,
        int24 spacing
    ) private {
        for (uint256 i = 0; i < symbols.length; ++i) {
            for (uint256 j = 0; j < paper.stocks.length; ++j) {
                if (!LibString.eq(paper.stocks[j].symbol, symbols[i])) continue;
                _pool(
                    factory,
                    paper.stocks[j].token,
                    paper.stocks[j].feed,
                    hop,
                    hopFeed,
                    spacing,
                    PaperListing.defaultDepth()
                );
            }
        }
    }
}
