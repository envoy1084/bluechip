// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

/// @notice One asset an operation is judged over: its position in the agent's assets, its token and decimals, the
/// account's balance before and after, its price (USD × 1e18 per whole token; 0 when the operation isn't priced) and
/// its catalog flags (`Catalog.CASH_LIKE`).
struct Holding {
    uint256 index;
    address token;
    uint256 decimals;
    uint256 before;
    uint256 afterward;
    uint256 price;
    uint8 flags;
}

/// @notice What an operation did to an account, measured from balances by `TradeGuard` and handed to the agent's rule
/// sets. Cash is the catalog's cash token, its amounts raw; values are USD × 1e18.
/// @dev `priced` is false when the operation moved an unpriced asset: then it moved only unpriced assets, all one way
/// with cash the other, and no value is filled in (`holdings` carry their balances only, `price` 0). Rules that judge
/// value pass such an operation; a rule that needs prices refuses the configurations that could make one.
struct Outcome {
    uint256 cashBefore;
    uint256 cashAfter;
    uint256 cashDecimals;
    /// @notice USD × 1e18 per whole cash token: $1 unless the catalog prices cash.
    uint256 cashPrice;
    Holding[] holdings;
    bool priced;
    uint256 totalBefore;
    uint256 totalAfter;
    /// @notice What the operation lost against the prices: `totalBefore - totalAfter`, or 0.
    uint256 lost;
    /// @notice One trade's size: the larger of what came in and what went out.
    uint256 traded;
    /// @notice Whether a price the operation traded on was paused (its market closed, or older than the live age).
    bool paused;
    uint256 time;
}
