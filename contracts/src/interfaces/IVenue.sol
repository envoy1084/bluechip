// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

/// @notice A venue adapter: reads one swap call an agent's operation makes to a venue, so `TradeGuard` can check it
/// without knowing the venue. Adapters are immutable, own nothing and keep no storage: `TradeGuard` calls them during
/// ERC-4337 validation, where only the account's storage may be touched.
interface IVenue {
    /// @notice The swap one call makes.
    /// @param tokenIn What the account pays.
    /// @param tokenOut What it receives.
    /// @param amountIn How much it pays: the exact allowance the operation must give `spender` first.
    /// @param spender Who the account approves (the router, or the venue's allowance holder).
    struct Swap {
        address tokenIn;
        address tokenOut;
        uint256 amountIn;
        address spender;
    }

    /// @notice Settings a catalog gives this venue that it doesn't accept.
    error InvalidSettings();

    /// @notice Whether the venue's routes can't be read here, so its input could go anywhere the route sends it: an
    /// agent using it needs a rule that bounds what it loses across trades.
    function opaque() external view returns (bool);

    /// @notice Reverts with `InvalidSettings` unless `settings` are ones `decode` reads for `target`. Called once,
    /// when a catalog listing the venue is published.
    function validateSettings(address target, bytes calldata settings) external view;

    /// @notice The swap `data` makes when called on `target` by `account`, if the call is one the venue allows: it
    /// pays `account`, asks a minimum out, takes no fee and gives no one else a claim on the input. `ok` false for
    /// anything else.
    function decode(address target, bytes calldata data, address account, bytes calldata settings)
        external
        view
        returns (bool ok, Swap memory swap);
}
