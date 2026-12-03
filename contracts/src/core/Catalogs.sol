// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {Catalog} from "./libraries/Catalog.sol";
import {ConfigStore} from "./libraries/ConfigStore.sol";

/// @title Catalogs
/// @notice Where catalogs are published: each validated once (`Catalog.pack`: tokens' and feeds' decimals read, venues'
/// settings checked by their adapters) and stored as an immutable data contract at the address its bytes determine.
/// `TradeGuard` lets an agent point only at a catalog published here. Anyone may publish; publishing the same catalog
/// again changes nothing. There is no owner: a catalog, once published, is what it is.
contract Catalogs {
    /// @notice Whether a catalog was published here.
    mapping(address catalog => bool) public isCatalog;

    event CatalogPublished(address indexed catalog);

    /// @notice Where the catalog `initData` describes is stored, or would be once published: validated as `publish`
    /// validates it (reading its tokens' and feeds' decimals, so they must exist).
    function addressOf(bytes calldata initData) external view returns (address catalog) {
        (catalog,) = ConfigStore.find(Catalog.pack(initData));
    }

    /// @notice Publishes a catalog: validates `initData` (`abi.encode(Catalog.Init)`) and stores it once.
    function publish(bytes calldata initData) external returns (address catalog) {
        catalog = ConfigStore.store(Catalog.pack(initData));
        if (isCatalog[catalog]) return catalog;
        isCatalog[catalog] = true;
        // After the catalog's views and a data contract's deployment, which runs no code: nothing can re-enter.
        // forge-lint: disable-next-line(reentrancy-events)
        emit CatalogPublished(catalog);
    }
}
