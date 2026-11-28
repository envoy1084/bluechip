// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {PaperPool} from "../../src/paper/PaperPool.sol";

/// @notice A stock paper lists: its symbol and name, and Chainlink's feed for it on Base, which seeds its paper price.
struct ListedStock {
    string symbol;
    string name;
    address baseFeed;
    /// @dev How its USDC pool's price moves with size when paper copies Base's depth.
    PaperPool.Depth measuredDepth;
}

/// @notice What paper money lists: Base's 13 stocks, Test WETH and Test cbBTC, and their pools. Every stock has a pool
/// against USDC, and the stocks with a WETH or cbBTC pool on Base have one on paper too, at Base's tick spacings, so
/// each of v1's paths has a paper copy.
/// @dev Fees are 0.03% everywhere, inside the 0.016% to 0.034% Base's stock pools charge. Paper's default depth is 2 bps
/// per $10,000 and never runs out; the measured depth approximates the weekend snapshot of
/// `research/v1/01-liquidity.md`: a slope from the $10k to the $100k cost, and the size past which a pool ran out.
library PaperListing {
    uint24 internal constant FEE_PIPS = 300;
    int24 internal constant STOCK_USDC_SPACING = 10;
    int24 internal constant USDC_WETH_SPACING = 50;
    int24 internal constant USDC_CBBTC_SPACING = 50;
    int24 internal constant STOCK_WETH_SPACING = 50;
    int24 internal constant STOCK_CBBTC_SPACING = 10;

    /// @notice Chainlink's ETH / USD and cbBTC / USD on Base, which seed paper's WETH and cbBTC prices.
    address internal constant BASE_ETH_FEED = 0x71041dddad3595F9CEd3DcCFBe3D1F4b0a16Bb70;
    address internal constant BASE_CBBTC_FEED = 0x07DA0E54543a844a80ABE69c8A12F22B3aA59f9D;

    function defaultDepth() internal pure returns (PaperPool.Depth memory) {
        return PaperPool.Depth({bpsPer10kUsd: 2, rangeUsdc: 0});
    }

    function stocks() internal pure returns (ListedStock[] memory listed) {
        listed = new ListedStock[](13);
        listed[0] = _stock("AAPL", "Apple", 0x787f13dEa48Db0897CbCDD985de77809D837F988, 6, 100_000);
        listed[1] = _stock("AMZN", "Amazon", 0x06A8E4b3aBB3B7543d8396FB2B763d22820cB295, 2, 0);
        listed[2] = _stock("ANT", "Anthropic", 0xeEDc7412E991a3F2BD693eb2aC7fB0F27d4660dA, 7, 0);
        listed[3] = _stock("CRCL", "Circle", 0x0231cF2635D1E17bB5c2462cc7504Ba1fBd61f33, 8, 100_000);
        listed[4] = _stock("GOOGL", "Alphabet", 0x5bF49E0ffA937CE2FfF033c739aD7C634c4D34F2, 2, 0);
        listed[5] = _stock("INTC", "Intel", 0xAB657C39bac0D5886250D70849e2E3E008F2EECB, 9, 100_000);
        listed[6] = _stock("META", "Meta Platforms", 0x6526aE6797A76123638b863AeE4dD27Ba4E4b27D, 2, 0);
        listed[7] = _stock("MSFT", "Microsoft", 0xeB10A6c9aa7E537aEd766C08c35Dae35B321b18c, 2, 0);
        listed[8] = _stock("MSTR", "Strategy", 0xB3cE282CD188b35DA0E38D8Bc7d58e33173D202a, 26, 180_000);
        listed[9] = _stock("NVDA", "NVIDIA", 0x04689a41629776563E6822F76f2e57D148d28513, 2, 0);
        listed[10] = _stock("SNDK", "Sandisk", 0x388b0dC46C0Fb05A74BeE0994fa5b02c6Fcca2eA, 3, 0);
        listed[11] = _stock("SPCX", "SpaceX", 0x6A634B235903C4ad6376892180d6fF8612e3Fa68, 3, 0);
        listed[12] = _stock("TSLA", "Tesla", 0xFaf869185383a24F8cb00e27BdA6b63B9905DCb4, 3, 120_000);
    }

    /// @notice The stocks with a WETH pool, and with a cbBTC pool, on Base.
    function wethPaired() internal pure returns (string[] memory symbols) {
        symbols = new string[](2);
        symbols[0] = "GOOGL";
        symbols[1] = "NVDA";
    }

    function cbBtcPaired() internal pure returns (string[] memory symbols) {
        symbols = new string[](1);
        symbols[0] = "MSTR";
    }

    function _stock(string memory symbol, string memory name, address baseFeed, uint16 bps, uint64 rangeUsd)
        private
        pure
        returns (ListedStock memory)
    {
        return ListedStock(symbol, name, baseFeed, PaperPool.Depth({bpsPer10kUsd: bps, rangeUsdc: rangeUsd * 1e6}));
    }
}
