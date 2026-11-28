// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {GuardConfig} from "../../src/lib/GuardConfig.sol";
import {Base} from "./Base.sol";

/// @notice Base's 13 listed stocks with their Chainlink feeds (the proxies: their aggregators refuse other callers), as
/// `packages/chain`'s Base deployment lists them, for guards valuing a whole portfolio on a fork. In ascending token
/// order, as a guard lists its markets.
library Markets {
    uint256 internal constant COUNT = 13;

    /// @notice Every stock as a guard's market; those in `tradable` may move.
    function all(address[] memory tradable) internal pure returns (GuardConfig.Market[] memory markets) {
        address[COUNT] memory tokens = [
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
        address[COUNT] memory feeds = [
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

        markets = new GuardConfig.Market[](COUNT);
        for (uint256 i = 0; i < COUNT; ++i) {
            bool canTrade = false;
            for (uint256 j = 0; j < tradable.length; ++j) {
                if (tradable[j] == tokens[i]) canTrade = true;
            }
            markets[i] = GuardConfig.Market(tokens[i], feeds[i], canTrade);
        }
    }
}
