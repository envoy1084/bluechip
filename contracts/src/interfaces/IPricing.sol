// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

/// @title IPricing
/// @notice Reads the prices an operation is valued at, from the feeds and sources its catalog lists.
interface IPricing {
    /// @notice An asset's price (USD × 1e18 per whole token), when it was set, and whether its market is open.
    struct Quote {
        uint256 price;
        uint256 updatedAt;
        bool open;
    }

    /// @notice Cash's price and the quotes of `catalog`'s assets at the indices `entries` at `time`, after checking its
    /// chain's sequencer: a Chainlink feed directly, an `IPriceSource` otherwise. Reverts when the sequencer is down, an
    /// entry has no positive price, or cash's price is older than `cashMaxAge`.
    function quote(address catalog, uint256[] calldata entries, uint256 time, uint256 cashMaxAge)
        external
        view
        returns (uint256 cashPrice, Quote[] memory quotes);
}
