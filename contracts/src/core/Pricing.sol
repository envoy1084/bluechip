// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {IPricing} from "../interfaces/IPricing.sol";
import {Catalog} from "./libraries/Catalog.sol";
import {Prices} from "./libraries/Prices.sol";
import {Value} from "./libraries/Value.sol";

/// @title Pricing
/// @notice A module of `TradeGuard`: reads the prices an operation is valued at, from its catalog's feeds and sources.
/// @dev Stateless, and called with `STATICCALL` after the calls (never in validation): a fault here can give a wrong
/// price, never write a ledger. The guard turns the prices into the outcome itself (`Value`). No owner.
contract Pricing is IPricing {
    /// @inheritdoc IPricing
    function quote(address catalog, uint256[] calldata entries, uint256 time, uint256 cashMaxAge)
        external
        view
        returns (uint256 cashPrice, Quote[] memory quotes)
    {
        Catalog.Header memory header = Catalog.header(catalog);
        Prices.checkSequencer(header.sequencerFeed, header.sequencerGrace, time);

        uint256 cashUpdatedAt;
        (cashPrice, cashUpdatedAt,) = Prices.read(header.cash, time);
        if (time > cashUpdatedAt && time - cashUpdatedAt > cashMaxAge) revert Value.PricesStale(header.cash.token);

        quotes = new Quote[](entries.length);
        for (uint256 i; i < entries.length; ++i) {
            Quote memory read = quotes[i];
            (read.price, read.updatedAt, read.open) = Prices.read(Catalog.asset(catalog, entries[i]), time);
        }
    }
}
