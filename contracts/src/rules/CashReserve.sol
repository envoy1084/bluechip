// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {TradeMath} from "../lib/TradeMath.sol";
import {Valuation} from "../lib/Valuation.sol";

/// @title CashReserve
/// @notice Cash that the operation spent stays at or above the reserve's share of the portfolio.
library CashReserve {
    /// @notice The smallest share of the portfolio kept in cash, in basis points.
    struct Config {
        uint16 minBps;
    }

    /// @notice Cash would fall under the reserve.
    error UnderCashReserve();

    function check(Valuation memory valuation, Config memory limits) internal pure {
        if (
            valuation.cashAfter < valuation.cashBefore
                && valuation.cashAfter * TradeMath.BPS < limits.minBps * valuation.totalAfter
        ) {
            revert UnderCashReserve();
        }
    }
}
