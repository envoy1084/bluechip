// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {TradeMath} from "../../core/libraries/TradeMath.sol";
import {Outcome} from "../../interfaces/types/Outcome.sol";

/// @title CashReserve
/// @notice Cash the operation spent stays at or above the reserve's share of the portfolio.
library CashReserve {
    /// @notice The smallest share of the portfolio kept in cash, in basis points.
    struct Config {
        uint16 minBps;
    }

    /// @notice Cash would fall under the reserve.
    error UnderCashReserve();

    function valid(Config memory limits) internal pure returns (bool) {
        return limits.minBps <= TradeMath.BPS;
    }

    function check(Outcome memory outcome, Config memory limits) internal pure {
        if (outcome.cashAfter >= outcome.cashBefore) return;
        uint256 cash = TradeMath.valueOf(outcome.cashAfter, outcome.cashPrice, outcome.cashDecimals);
        if (cash * TradeMath.BPS < limits.minBps * outcome.totalAfter) revert UnderCashReserve();
    }
}
