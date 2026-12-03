// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {Outcome} from "../../interfaces/types/Outcome.sol";

/// @notice The size a fee is measured against, shared by `TradeGuard`'s ceiling and the fee schedules, so both read an
/// operation the same way.
library Fees {
    /// @notice The most any fee may be, in basis points of what an operation traded, whatever a schedule allows.
    uint256 internal constant MAX_BPS = 100;

    /// @notice What `outcome` traded, in the cash token's raw units: a priced operation's `traded` at cash's price,
    /// rounded down; an unpriced one's cash moved (it moves only unpriced assets, all one way, with cash the other).
    /// `outcome` carries cash with the fee added back, as the rules see it.
    function tradedCash(Outcome memory outcome) internal pure returns (uint256) {
        if (!outcome.priced) {
            return outcome.cashAfter > outcome.cashBefore
                ? outcome.cashAfter - outcome.cashBefore
                : outcome.cashBefore - outcome.cashAfter;
        }
        uint256 unit;
        // Cash's decimals are at most 36 (a catalog refuses more): one `EXP`, never overflowing.
        unchecked {
            unit = 10 ** outcome.cashDecimals;
        }
        // A priced operation read cash's price, which is never 0 (`Prices.read`).
        return outcome.traded * unit / outcome.cashPrice;
    }
}
