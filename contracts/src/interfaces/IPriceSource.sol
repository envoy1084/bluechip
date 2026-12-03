// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {IERC165} from "./IERC165.sol";

/// @notice A price source for assets a catalog doesn't price with a Chainlink feed: a pull oracle (Pyth, Chainlink Data
/// Streams), a pool's average price, or several sources that must agree. Immutable and without an owner.
interface IPriceSource is IERC165 {
    /// @notice `token`'s price: USD × 1e18 per whole token (any corporate-action multiplier applied), when it was
    /// set, and whether its market is open now. A price of 0 is no price.
    function price(address token) external view returns (uint256 usd, uint256 updatedAt, bool marketOpen);

    /// @notice Posts a signed price report, for sources that need one onchain before they're read. An agent's
    /// operation may call it first, sending no value; the source pays any verification fee itself. The agent picks the
    /// report, and the guard then judges the agent's trade at it: a source must refuse a report older than the one it
    /// holds, so an agent can only make its price fresher, never choose an older one.
    function update(bytes calldata report) external;
}
