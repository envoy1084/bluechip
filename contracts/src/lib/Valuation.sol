// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

/// @notice One stock the operation is judged over: its position in the guard's markets, its balances before and after,
/// and its price at Chainlink.
/// @dev USDC has 6 decimals, stock tokens 8, Chainlink's stock feeds 8.
struct Holding {
    uint256 index;
    address token;
    uint256 before;
    uint256 afterward;
    uint256 price;
}

/// @notice What an operation did to an account, valued once by `TradeGuard` at Chainlink's prices, for its rules: the
/// account's cash and the stocks judged (those held or moved), their total value, the value lost to prices, the value
/// traded (the larger of cash moved and stocks moved), whether a traded price was paused, and the time.
/// @dev In the traded scope only the stocks that moved are judged, so the totals cover cash and those; `lost` is the
/// same in both scopes, since a stock that didn't move adds the same value before and after.
struct Valuation {
    uint256 cashBefore;
    uint256 cashAfter;
    Holding[] holdings;
    uint256 totalBefore;
    uint256 totalAfter;
    uint256 lost;
    uint256 traded;
    bool paused;
    uint256 time;
}
