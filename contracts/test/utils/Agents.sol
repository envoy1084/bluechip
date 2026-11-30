// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {TradeConfig} from "../../src/lib/TradeConfig.sol";
import {Base} from "./Base.sol";

/// @notice Agents' trading configurations for the tests, built as the owner signs them (`TradeConfig.Init`).
/// `momentum` is the worked example of `research/v1/03-trade-policy.md`.
library Agents {
    bytes32 internal constant MOMENTUM = keccak256("agent: momentum");

    /// @notice Mode both; at most $500 of one stock per operation and $2,000 of buys a day; 4 pairs; NVDA, MSTR, AAPL
    /// and TSLA; their USDC pools, USDC/cbBTC and cbBTC/MSTR; MetaDEX (single and paths), Kyber and 0x.
    function momentum() internal pure returns (TradeConfig.Init memory init) {
        init.version = TradeConfig.VERSION;
        init.settings =
            TradeConfig.Settings({mode: TradeConfig.BOTH, maxPairs: 4, maxUsdcIn: 500e6, dailyBudget: 2000e6});
        init.agent = MOMENTUM;

        init.stocks = new address[](4);
        init.stocks[0] = Base.NVDA;
        init.stocks[1] = Base.MSTR;
        init.stocks[2] = Base.AAPL;
        init.stocks[3] = Base.TSLA;

        init.pools = new TradeConfig.Pool[](5);
        init.pools[0] = TradeConfig.Pool(Base.USDC, Base.NVDA, Base.STOCK_USDC_SPACING);
        init.pools[1] = TradeConfig.Pool(Base.USDC, Base.MSTR, Base.STOCK_USDC_SPACING);
        init.pools[2] = TradeConfig.Pool(Base.USDC, Base.AAPL, Base.STOCK_USDC_SPACING);
        init.pools[3] = TradeConfig.Pool(Base.USDC, Base.CBBTC, Base.USDC_CBBTC_SPACING);
        init.pools[4] = TradeConfig.Pool(Base.CBBTC, Base.MSTR, Base.CBBTC_MSTR_SPACING);

        init.venues = new TradeConfig.Venue[](3);
        init.venues[0] = TradeConfig.Venue(
            TradeConfig.SLIPSTREAM, TradeConfig.SINGLE | TradeConfig.PATH, Base.METADEX_ROUTER, address(0)
        );
        init.venues[1] = TradeConfig.Venue(TradeConfig.KYBER, 0, Base.KYBER_ROUTER, address(0));
        init.venues[2] = TradeConfig.Venue(TradeConfig.ZEROX, 0, Base.ALLOWANCE_HOLDER, Base.SETTLER);
    }

    /// @notice Momentum in another direction.
    function withMode(TradeConfig.Init memory init, uint8 mode) internal pure returns (TradeConfig.Init memory) {
        init.settings.mode = mode;
        return init;
    }

    /// @notice Momentum with only MetaDEX, allowing `shapes`.
    function slipstreamOnly(TradeConfig.Init memory init, uint8 shapes)
        internal
        pure
        returns (TradeConfig.Init memory)
    {
        init.venues = new TradeConfig.Venue[](1);
        init.venues[0] = TradeConfig.Venue(TradeConfig.SLIPSTREAM, shapes, Base.METADEX_ROUTER, address(0));
        return init;
    }

    function encode(TradeConfig.Init memory init) internal pure returns (bytes memory) {
        return abi.encode(init);
    }
}
