// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {AgentConfig} from "../../src/core/libraries/AgentConfig.sol";
import {Catalog} from "../../src/core/libraries/Catalog.sol";
import {Agents} from "./Agents.sol";
import {Base} from "./Base.sol";
import {Rules} from "./Rules.sol";

/// @notice Base's 13 listed stocks with their Chainlink feeds (the proxies: their aggregators refuse other callers), as
/// `packages/chain`'s Base deployment lists them, for the fork tests: a catalog of all of them, and agents valuing the
/// whole portfolio or trading Momentum's four.
library BaseStocks {
    uint256 internal constant COUNT = 13;

    function tokens() internal pure returns (address[COUNT] memory) {
        return [
            0xb20000000000000000000016e38FD364d271Ba28, // ANT
            0xB20000000000000000000019f6E7C675b73C2e4D, // CRCL
            Base.TSLA,
            Base.GOOGL,
            0xb200000000000000000000397293Cb8cda9a10c5, // SNDK
            Base.MSTR,
            0xB2000000000000000000004AFF16039bA04bdFBc, // INTC
            Base.NVDA,
            0xb2000000000000000000007b9fcbd005511aCBd5, // SPCX
            0xb2000000000000000000008bC8786B856E61707C, // META
            0xB200000000000000000000Ab99cFa739E253872B, // MSFT
            Base.AAPL,
            0xb200000000000000000000d9192b6B456483C2E8 // AMZN
        ];
    }

    function feeds() internal pure returns (address[COUNT] memory) {
        return [
            0xeEDc7412E991a3F2BD693eb2aC7fB0F27d4660dA, // ANT
            0x0231cF2635D1E17bB5c2462cc7504Ba1fBd61f33, // CRCL
            0xFaf869185383a24F8cb00e27BdA6b63B9905DCb4, // TSLA
            0x5bF49E0ffA937CE2FfF033c739aD7C634c4D34F2, // GOOGL
            0x388b0dC46C0Fb05A74BeE0994fa5b02c6Fcca2eA, // SNDK
            0xB3cE282CD188b35DA0E38D8Bc7d58e33173D202a, // MSTR
            0xAB657C39bac0D5886250D70849e2E3E008F2EECB, // INTC
            0x04689a41629776563E6822F76f2e57D148d28513, // NVDA
            0x6A634B235903C4ad6376892180d6fF8612e3Fa68, // SPCX
            0x6526aE6797A76123638b863AeE4dD27Ba4E4b27D, // META
            0xeB10A6c9aa7E537aEd766C08c35Dae35B321b18c, // MSFT
            0x787f13dEa48Db0897CbCDD985de77809D837F988, // AAPL
            0x06A8E4b3aBB3B7543d8396FB2B763d22820cB295 // AMZN
        ];
    }

    /// @notice Every stock, a US equity on its feed, and Momentum's venues (MetaDEX over its pools, Kyber, and 0x
    /// through `settler`), on Base's sequencer feed.
    function catalog(Agents.Adapters memory adapters, address settler)
        internal
        pure
        returns (Catalog.Init memory init)
    {
        init = Agents.catalog(adapters, Base.SEQUENCER_UPTIME_FEED, [address(0), address(0), address(0), address(0)]);
        address[COUNT] memory listed = tokens();
        address[COUNT] memory listedFeeds = feeds();
        init.assets = new Catalog.Asset[](COUNT);
        for (uint256 i; i < COUNT; ++i) {
            init.assets[i] =
                Catalog.Asset(listed[i], Catalog.Price(Catalog.CHAINLINK, Catalog.US_EQUITY, listedFeeds[i]), 0);
        }
        init.venues[Agents.ZEROX].settings = abi.encodePacked(settler);
    }

    /// @notice A trader over every stock, trading Momentum's four (NVDA, MSTR, AAPL, TSLA), every venue: trade rules, a
    /// 3% collar and $1,000 of slippage a week, trading on paused prices (the fork's block is a Saturday).
    function trader(address catalogAddress, address ruleSet, address hook)
        internal
        pure
        returns (AgentConfig.Init memory init)
    {
        init = Agents.momentum(catalogAddress, ruleSet, hook);
        init.prices.tradeWhilePaused = true;
        init.maxCashIn = 1_000_000e6;
        init.dailyCash = 1_000_000e6;
        init.assets = new uint16[](COUNT);
        for (uint256 i; i < COUNT; ++i) {
            init.assets[i] = uint8(i);
        }
        // TSLA, MSTR, NVDA and AAPL, by their positions above.
        init.tradable = uint32(1 << 2 | 1 << 5 | 1 << 7 | 1 << 11);
        init.ruleSets[0].rules = abi.encodePacked(
            Rules.tradeSize(1e18, 1e24), Rules.fairPrice(300, 300), Rules.slippageBudget(1000e18, 7 days)
        );
    }

    /// @notice The trader in the portfolio scope, with a stock cap and a cash reserve that never bind: every stock read
    /// and valued on each trade.
    function stockPicker(address catalogAddress, address ruleSet, address hook)
        internal
        pure
        returns (AgentConfig.Init memory init)
    {
        init = trader(catalogAddress, ruleSet, hook);
        init.scope = AgentConfig.PORTFOLIO;
        init.ruleSets[0].rules = abi.encodePacked(
            Rules.tradeSize(1e18, 1e24),
            Rules.fairPrice(300, 300),
            Rules.stockCap(10_000),
            Rules.cashReserve(0),
            Rules.slippageBudget(1000e18, 7 days)
        );
    }
}
