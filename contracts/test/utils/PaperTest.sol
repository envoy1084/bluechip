// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {Test} from "forge-std/Test.sol";

import {PaperAddresses, PaperExchange, SeedPrices} from "../../script/lib/PaperExchange.sol";
import {MintableToken} from "../../src/paper/MintableToken.sol";
import {PaperFactory} from "../../src/paper/PaperFactory.sol";
import {PaperPaths} from "../../src/paper/PaperPaths.sol";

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
}
