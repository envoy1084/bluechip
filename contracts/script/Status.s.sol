// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {Script, console2} from "forge-std/Script.sol";

import {PaperFactory} from "../src/paper/PaperFactory.sol";
import {ContractSpec, Contracts, Network} from "./config/Contracts.sol";
import {PaperListing} from "./config/PaperListing.sol";
import {PaperAddresses, PaperExchange} from "./lib/PaperExchange.sol";
import {Preflight} from "./lib/Preflight.sol";

/// @notice What is deployed on one chain, read-only: the pre-flight checks and each of bluechip's contracts (and, on
/// Base Sepolia, paper's exchange, which depends on its operator).
/// - `run(operator)`: a report.
/// - `record(operator)`: `deployments/<chainId>.json`, every deployed contract as the chain has it (address, CREATE2
///   salt, initcode and runtime code hashes); `node scripts/bin.ts contracts record` adds each creating transaction and
///   the source, and generates `packages/chain`'s modules from it.
/// - `predict()`: `out/predicted/8453.json`, each contract's artifact, address, salt and initcode on Base and the devnet,
///   without a chain, for `contracts build` and the devnet's local deploy.
/// Usage: forge script script/Status.s.sol --rpc-url <url> --sig "run(address)" <operator>
contract Status is Script {
    function run(address operator) external {
        Preflight.Result memory checks = Preflight.run();
        console2.log("chain", block.chainid);
        console2.log("  create2 factory   ", checks.factory);
        console2.log("  entrypoint v0.7   ", checks.entryPoint);
        console2.log("  cancun opcodes    ", checks.cancun);
        console2.log("  p256 precompile   ", checks.p256);
        console2.log("  p256 unforgeable  ", checks.p256Safe);
        console2.log("  kernel 3.3        ", checks.kernel);
        console2.log("  namera v2         ", checks.namera);
        console2.log("  b20 stocks        ", checks.b20);

        ContractSpec[] memory specs = Contracts.all();
        uint256 missing = 0;
        for (uint256 i = 0; i < specs.length; ++i) {
            address target = Contracts.addressOf(specs[i]);
            bool deployed = target.code.length != 0;
            if (!deployed) ++missing;
            console2.log(string.concat("  ", specs[i].label), target, deployed);
        }
        if (block.chainid == Contracts.BASE_SEPOLIA) {
            PaperAddresses memory paper = PaperExchange.predict(operator);
            console2.log("  paper exchange    ", paper.router, paper.router.code.length != 0);
            address catalog = PaperExchange.publishedCatalog(paper);
            console2.log("  paper catalog     ", catalog, catalog != address(0));
        }

        console2.log("  contracts missing ", missing, "of", specs.length);
        console2.log("  ready             ", Preflight.ok(checks, block.chainid));
    }

    function record(address operator) external {
        string memory contracts = "contracts";
        string memory json = "";
        ContractSpec[] memory specs = Contracts.all();
        for (uint256 i = 0; i < specs.length; ++i) {
            json = _record(contracts, json, specs[i]);
        }
        if (block.chainid == Contracts.BASE_SEPOLIA) {
            ContractSpec[] memory paperSpecs = PaperExchange.specs(operator);
            for (uint256 i = 0; i < paperSpecs.length; ++i) {
                json = _record(contracts, json, paperSpecs[i]);
            }
        }

        string memory root = "deployment";
        vm.serializeUint(root, "chainId", block.chainid);
        if (block.chainid == Contracts.BASE_SEPOLIA) vm.serializeString(root, "paper", _paper(operator));
        string memory document = vm.serializeString(root, "contracts", bytes(json).length == 0 ? "{}" : json);
        vm.createDir("deployments", true);
        vm.writeJson(document, string.concat("deployments/", vm.toString(block.chainid), ".json"));
    }

    function predict() external {
        string memory contracts = "predicted";
        string memory json = "";
        ContractSpec[] memory specs = Contracts.all();
        for (uint256 i = 0; i < specs.length; ++i) {
            string memory key = specs[i].label;
            vm.serializeString(key, "artifact", specs[i].artifact);
            vm.serializeAddress(key, "address", Contracts.addressOf(specs[i]));
            vm.serializeBytes32(key, "salt", Contracts.salt(specs[i]));
            json = vm.serializeString(contracts, key, vm.serializeBytes(key, "initcode", Contracts.initcode(specs[i])));
        }
        vm.createDir("out/predicted", true);
        vm.writeJson(json, string.concat("out/predicted/", vm.toString(Contracts.BASE), ".json"));
    }

    /// @notice Paper's addresses before it's deployed, for `operator`: what `record` will find there, written to
    /// `out/predicted/84532.json` for `contracts predict --network sepolia`.
    function predictPaper(address operator) external {
        string memory contracts = "contracts";
        string memory json = "";
        ContractSpec[] memory specs = Contracts.all();
        for (uint256 i = 0; i < specs.length; ++i) {
            string memory key = specs[i].label;
            json =
                vm.serializeString(contracts, key, vm.serializeAddress(key, "address", Contracts.addressOf(specs[i])));
        }

        string memory root = "deployment";
        vm.serializeUint(root, "chainId", Contracts.BASE_SEPOLIA);
        vm.serializeString(root, "paper", _paper(operator));
        string memory document = vm.serializeString(root, "contracts", json);
        vm.createDir("out/predicted", true);
        vm.writeJson(document, string.concat("out/predicted/", vm.toString(Contracts.BASE_SEPOLIA), ".json"));
    }

    function network(address operator) public view returns (Network memory) {
        return block.chainid == Contracts.BASE_SEPOLIA ? PaperExchange.network(operator) : Contracts.base();
    }

    /// @dev `spec`'s entry added to the `contracts` object, if its code is on chain: its artifact, constructor
    /// arguments (for source verification), address, CREATE2 salt, and initcode and runtime code hashes.
    function _record(string memory contracts, string memory json, ContractSpec memory spec)
        private
        returns (string memory)
    {
        address target = Contracts.addressOf(spec);
        if (target.code.length == 0) return json;

        string memory key = spec.label;
        vm.serializeString(key, "artifact", spec.artifact);
        vm.serializeBytes(key, "args", spec.args);
        vm.serializeAddress(key, "address", target);
        vm.serializeBytes32(key, "salt", Contracts.salt(spec));
        vm.serializeBytes32(key, "initcodeHash", keccak256(Contracts.initcode(spec)));
        return vm.serializeString(contracts, key, vm.serializeBytes32(key, "runtimeCodeHash", keccak256(target.code)));
    }

    /// @dev Paper's exchange: the CREATE2 contracts, the hop pools, and each stock's token, feed and pools (zero where
    /// it has none).
    function _paper(address operator) private returns (string memory) {
        PaperAddresses memory paper = PaperExchange.predict(operator);
        string memory key = "paper";
        vm.serializeAddress(key, "operator", operator);
        vm.serializeAddress(key, "catalog", PaperExchange.publishedCatalog(paper));
        vm.serializeAddress(key, "usdc", paper.usdc);
        vm.serializeAddress(key, "weth", paper.weth);
        vm.serializeAddress(key, "cbBtc", paper.cbBtc);
        vm.serializeAddress(key, "feedWriter", paper.feedWriter);
        vm.serializeAddress(key, "sequencerFeed", paper.sequencerFeed);
        vm.serializeAddress(key, "ethFeed", paper.ethFeed);
        vm.serializeAddress(key, "cbBtcFeed", paper.cbBtcFeed);
        vm.serializeAddress(key, "factory", paper.factory);
        vm.serializeAddress(key, "router", paper.router);
        vm.serializeAddress(key, "quoter", paper.quoter);
        vm.serializeAddress(key, "aggregator", paper.aggregator);
        vm.serializeAddress(key, "allowanceHolder", paper.allowanceHolder);
        vm.serializeAddress(key, "settler", paper.settler);
        uint256 count = paper.stocks.length;
        vm.serializeAddress(
            key, "usdcWethPool", _pool(paper, paper.usdc, paper.weth, PaperListing.USDC_WETH_SPACING, count)
        );
        vm.serializeAddress(
            key, "usdcCbBtcPool", _pool(paper, paper.usdc, paper.cbBtc, PaperListing.USDC_CBBTC_SPACING, count + 1)
        );

        string memory stocks = "stocks";
        string memory list = "";
        for (uint256 i = 0; i < count; ++i) {
            string memory stock = paper.stocks[i].symbol;
            address token = paper.stocks[i].token;
            vm.serializeAddress(stock, "token", token);
            vm.serializeAddress(stock, "feed", paper.stocks[i].feed);
            vm.serializeAddress(stock, "wethPool", _paired(paper, i, PaperListing.wethPaired(), paper.weth, count + 2));
            vm.serializeAddress(
                stock,
                "cbBtcPool",
                _paired(paper, i, PaperListing.cbBtcPaired(), paper.cbBtc, count + 2 + PaperListing.wethPaired().length)
            );
            list = vm.serializeString(
                stocks,
                stock,
                vm.serializeAddress(stock, "pool", _pool(paper, token, paper.usdc, PaperListing.STOCK_USDC_SPACING, i))
            );
        }
        return vm.serializeString(key, "stocks", list);
    }

    /// @dev Stock `index`'s pool against `hop` if it's one of `symbols` (the `first` pool created after them), else 0.
    function _paired(PaperAddresses memory paper, uint256 index, string[] memory symbols, address hop, uint256 first)
        private
        view
        returns (address)
    {
        for (uint256 j = 0; j < symbols.length; ++j) {
            if (keccak256(bytes(symbols[j])) != keccak256(bytes(paper.stocks[index].symbol))) continue;
            int24 spacing = hop == paper.weth ? PaperListing.STOCK_WETH_SPACING : PaperListing.STOCK_CBBTC_SPACING;
            return _pool(paper, paper.stocks[index].token, hop, spacing, first + j);
        }
        return address(0);
    }

    /// @dev A pool of paper's factory: the one it has, or, before it's deployed, where its `order`th creation lands
    /// (`PaperExchange.deploy` creates the stocks' USDC pools, the hops' USDC pools, then the stocks' hop pools).
    function _pool(PaperAddresses memory paper, address tokenA, address tokenB, int24 spacing, uint256 order)
        private
        view
        returns (address)
    {
        if (paper.factory.code.length != 0) return PaperFactory(paper.factory).getPool(tokenA, tokenB, spacing);
        // A contract's nonce starts at 1.
        return vm.computeCreateAddress(paper.factory, order + 1);
    }
}
