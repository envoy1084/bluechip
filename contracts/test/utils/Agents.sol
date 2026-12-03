// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {AgentConfig} from "../../src/core/libraries/AgentConfig.sol";
import {Catalog} from "../../src/core/libraries/Catalog.sol";
import {SlipstreamCalls} from "../../src/venues/calls/SlipstreamCalls.sol";
import {Base} from "./Base.sol";
import {Rules} from "./Rules.sol";

/// @notice Momentum, the worked example of `research/v1/03-trade-policy.md`, on Base's addresses: its catalog and its
/// configuration, as the integration and fork tests use them.
library Agents {
    bytes32 internal constant MOMENTUM = keccak256("agent: momentum");

    /// @notice What the catalog's venues are, by index.
    uint8 internal constant METADEX = 0;
    uint8 internal constant KYBER = 1;
    uint8 internal constant ZEROX = 2;

    /// @notice The contracts a catalog lists for each venue.
    struct Adapters {
        address slipstream;
        address kyber;
        address zeroEx;
    }

    /// @notice Momentum's Slipstream pools: NVDA, MSTR and AAPL against USDC, USDC/cbBTC and cbBTC/MSTR, 16 bytes each,
    /// as `SlipstreamVenue`'s settings list them after their shapes byte.
    function momentumPools() internal pure returns (bytes memory) {
        return abi.encodePacked(
            SlipstreamCalls.poolKey(Base.USDC, Base.NVDA, Base.STOCK_USDC_SPACING),
            SlipstreamCalls.poolKey(Base.USDC, Base.MSTR, Base.STOCK_USDC_SPACING),
            SlipstreamCalls.poolKey(Base.USDC, Base.AAPL, Base.STOCK_USDC_SPACING),
            SlipstreamCalls.poolKey(Base.USDC, Base.CBBTC, Base.USDC_CBBTC_SPACING),
            SlipstreamCalls.poolKey(Base.CBBTC, Base.MSTR, Base.CBBTC_MSTR_SPACING)
        );
    }

    /// @notice A catalog of Base's USDC and NVDA, MSTR, AAPL and TSLA (each a US equity on its Chainlink feed, in
    /// `feeds`' order), with MetaDEX (single pools and paths, Momentum's pools), Kyber and 0x.
    function catalog(Adapters memory adapters, address sequencerFeed, address[4] memory feeds)
        internal
        pure
        returns (Catalog.Init memory init)
    {
        init.version = Catalog.VERSION;
        init.cash = Base.USDC;
        init.sequencerFeed = sequencerFeed;
        init.sequencerGrace = 1 hours;
        address[4] memory stocks = [Base.NVDA, Base.MSTR, Base.AAPL, Base.TSLA];
        init.assets = new Catalog.Asset[](4);
        for (uint256 i; i < 4; ++i) {
            init.assets[i] = Catalog.Asset(stocks[i], Catalog.Price(Catalog.CHAINLINK, Catalog.US_EQUITY, feeds[i]), 0);
        }
        init.venues = new Catalog.Venue[](3);
        init.venues[METADEX] =
            Catalog.Venue(adapters.slipstream, Base.METADEX_ROUTER, abi.encodePacked(uint8(3), momentumPools()));
        init.venues[KYBER] = Catalog.Venue(adapters.kyber, Base.KYBER_ROUTER, "");
        init.venues[ZEROX] = Catalog.Venue(adapters.zeroEx, Base.ALLOWANCE_HOLDER, abi.encodePacked(Base.SETTLER));
    }

    /// @notice Momentum on `catalog`: both ways over its four stocks, every venue, at most $500 of cash per
    /// operation and $2,000 of buys a day, 4 legs; trades of $5 to $1,000, a 1% collar (0.5% paused) and $40 of
    /// slippage a week (opaque venues need a loss bound), in the traded scope.
    function momentum(address catalogAddress, address ruleSet, address hook)
        internal
        pure
        returns (AgentConfig.Init memory init)
    {
        init.version = AgentConfig.VERSION;
        init.catalog = catalogAddress;
        init.hook = hook;
        init.agent = MOMENTUM;
        init.mode = AgentConfig.BOTH;
        init.scope = AgentConfig.TRADED;
        init.prices = AgentConfig.Prices({tradeWhilePaused: false, liveAge: 26 hours, pausedAge: 80 hours});
        init.maxLegs = 4;
        init.assets = new uint16[](4);
        (init.assets[0], init.assets[1], init.assets[2], init.assets[3]) = (0, 1, 2, 3);
        init.tradable = 0xf;
        init.venues = new uint8[](3);
        (init.venues[0], init.venues[1], init.venues[2]) = (METADEX, KYBER, ZEROX);
        init.maxCashIn = 500e6;
        init.dailyCash = 2000e6;
        init.ruleSets = new AgentConfig.RuleSet[](1);
        init.ruleSets[0] = AgentConfig.RuleSet(
            ruleSet,
            abi.encodePacked(
                Rules.tradeSize(5e18, 1000e18), Rules.fairPrice(100, 50), Rules.slippageBudget(40e18, 7 days)
            )
        );
    }
}
