// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

/// @notice The integer math behind the rules: values in USD × 1e18 rounded down, weights and drift in basis points from
/// exact values, and a ledger that decays over its window, rounded up.
library TradeMath {
    uint256 internal constant BPS = 10_000;
    /// @dev Values and prices are USD × 1e18.
    uint256 internal constant ONE = 1e18;

    /// @dev What `amount` of a token with `decimals` is worth at `price` (USD × 1e18 per whole token), rounded down.
    /// Amounts stay under 2^128 and prices under 2^96 for any real token, so the product can't overflow.
    function valueOf(uint256 amount, uint256 price, uint256 decimals) internal pure returns (uint256) {
        uint256 unit;
        // A token's decimals are at most 36 (a catalog refuses more), so `10 ** decimals` can't overflow; unchecked, it
        // is one `EXP`, where the checked form is a loop.
        unchecked {
            unit = 10 ** decimals;
        }
        return amount * price / unit;
    }

    /// @dev Whether `value` is at most `bps` of `total`, exactly.
    function isAtMostBps(uint256 value, uint256 total, uint256 bps) internal pure returns (bool) {
        return value * BPS <= bps * total;
    }

    /// @dev How far `values` (summing to `total`) are from `targets`, in basis points, rounded down:
    /// `½ Σ |valueᵢ × 10,000 − targetᵢ × total| / total`.
    function drift(uint256[] memory values, uint256 total, uint256[] memory targets) internal pure returns (uint256) {
        if (total == 0) return 0;
        uint256 distance = 0;
        for (uint256 i; i < values.length; ++i) {
            uint256 have = values[i] * BPS;
            uint256 want = targets[i] * total;
            distance += have > want ? have - want : want - have;
        }
        return distance / (2 * total);
    }

    /// @dev A ledger's amount at `time`: it decays linearly to nothing over `window` seconds from `updatedAt`, rounded
    /// up so a budget never frees up early.
    function decayed(uint256 used, uint256 updatedAt, uint256 time, uint256 window) internal pure returns (uint256) {
        uint256 elapsed = time > updatedAt ? time - updatedAt : 0;
        if (elapsed >= window) return 0;
        return (used * (window - elapsed) + window - 1) / window;
    }
}
