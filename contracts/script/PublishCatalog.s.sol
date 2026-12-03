// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {Script, console2} from "forge-std/Script.sol";

import {Catalogs} from "../src/core/Catalogs.sol";
import {Contracts} from "./config/Contracts.sol";

/// @notice Publishes a network's catalog in `Catalogs`, after its contracts are deployed: `initData` is
/// `abi.encode(Catalog.Init)`, built by `packages/chain` from the network's deployment (its stocks, feeds, pools and
/// aggregators), so the catalog is written in one place. Publishing it again changes nothing.
/// Usage: forge script script/PublishCatalog.s.sol --rpc-url <url> --sig "run(bytes)" <initData> [--broadcast];
///        `node scripts/bin.ts contracts deploy` runs it with the deployment's catalog.
contract PublishCatalog is Script {
    error CatalogsMissing(address catalogs);

    function run(bytes calldata initData) external returns (address catalog) {
        Catalogs catalogs = Catalogs(Contracts.addressOf(Contracts.all()[0]));
        if (address(catalogs).code.length == 0) revert CatalogsMissing(address(catalogs));

        uint256 key = vm.envOr("OPERATOR_PRIVATE_KEY", uint256(0));
        if (key == 0) vm.startBroadcast();
        else vm.startBroadcast(key);
        catalog = catalogs.publish(initData);
        vm.stopBroadcast();
        console2.log("catalog", catalog);
    }
}
