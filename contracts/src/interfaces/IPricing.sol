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

    /// @notice Cash's quote and the quotes of `catalog`'s assets at the indices `entries` at `time`, after checking its
    /// chain's sequencer: a Chainlink feed directly, an `IPriceSource` otherwise. Reverts when the sequencer is down or a
    /// price is missing (none, or not positive); how old a price may be is the outcome's to judge.
    function quote(address catalog, uint256[] calldata entries, uint256 time)
        external
        view
        returns (Quote memory cash, Quote[] memory quotes);
}
