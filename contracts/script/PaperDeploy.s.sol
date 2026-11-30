// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {Script, console2} from "forge-std/Script.sol";

import {TradeGuard} from "../src/TradeGuard.sol";
import {ContractSpec, Contracts} from "./config/Contracts.sol";
import {ListedStock, PaperListing} from "./config/PaperListing.sol";
import {PaperAddresses, PaperExchange, SeedPrices} from "./lib/PaperExchange.sol";
import {Preflight} from "./lib/Preflight.sol";

interface IChainlinkFeed {
    function latestRoundData() external view returns (uint80, int256, uint256, uint256, uint80);
}

/// @notice Deploys paper money on Base Sepolia for the broadcasting operator: the paper exchange, then bluechip's
/// contracts (the same on every network) and paper's catalog. Feeds never written start at Chainlink's
/// price on Base (read from a fork of Base, `BASE_RPC_URL`); the server's `PaperFeeds` moves them after. Safe to re-run.
/// Usage: OPERATOR_PRIVATE_KEY=… PAPER_RPC_URL=… BASE_RPC_URL=… forge script script/PaperDeploy.s.sol --rpc-url paper
///        [--broadcast] [--sig "run(bool)" true] (Base's measured depth). `node scripts/bin.ts contracts deploy
///        --network sepolia` sets the environment from `deploy/.env.paper`, keeping the key off the command line; without
///        `OPERATOR_PRIVATE_KEY` it broadcasts as forge's sender (`--account`).
contract PaperDeploy is Script {
    error PreflightFailed(uint256 chainId);
    error UnsupportedChain(uint256 chainId);

    function run() external {
        run(false);
    }

    function run(bool measuredDepth) public {
        if (block.chainid != Contracts.BASE_SEPOLIA) revert UnsupportedChain(block.chainid);
        if (!Preflight.ok(Preflight.run(), block.chainid)) revert PreflightFailed(block.chainid);
        SeedPrices memory prices = basePrices();

        uint256 key = vm.envOr("OPERATOR_PRIVATE_KEY", uint256(0));
        if (key == 0) vm.startBroadcast();
        else vm.startBroadcast(key);
        (, address operator,) = vm.readCallers();
        PaperAddresses memory paper = PaperExchange.deploy(operator, prices, measuredDepth);
        ContractSpec[] memory specs = Contracts.all();
        for (uint256 i = 0; i < specs.length; ++i) {
            console2.log(specs[i].label, Contracts.deploy(specs[i]));
        }
        address[3] memory adapters =
            [Contracts.addressOf(specs[2]), Contracts.addressOf(specs[3]), Contracts.addressOf(specs[4])];
        address catalog =
            TradeGuard(Contracts.addressOf(specs[0])).publish(abi.encode(PaperExchange.catalog(paper, adapters)));
        vm.stopBroadcast();

        console2.log("paper catalog", catalog);

        console2.log("paper USDC", paper.usdc);
        console2.log("paper router", paper.router);
    }

    /// @notice Every listed stock's, ETH's and cbBTC's latest price on Base.
    function basePrices() public returns (SeedPrices memory prices) {
        uint256 paperFork = vm.activeFork();
        vm.createSelectFork("base");

        ListedStock[] memory listed = PaperListing.stocks();
        prices.stocks = new int256[](listed.length);
        for (uint256 i = 0; i < listed.length; ++i) {
            prices.stocks[i] = _answer(listed[i].baseFeed);
        }
        prices.eth = _answer(PaperListing.BASE_ETH_FEED);
        prices.cbBtc = _answer(PaperListing.BASE_CBBTC_FEED);

        vm.selectFork(paperFork);
    }

    function _answer(address feed) private view returns (int256 answer) {
        // forge-lint: disable-next-line(unused-return)
        (, answer,,,) = IChainlinkFeed(feed).latestRoundData();
    }
}
