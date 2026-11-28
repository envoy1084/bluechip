// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {TradeMath} from "../lib/TradeMath.sol";
import {Valuation} from "../lib/Valuation.sol";

/// @title FairPrice
/// @notice The whole operation loses at most the collar of what it traded, against Chainlink's prices: a tighter collar
/// while a traded price is paused (weekends and holidays).
library FairPrice {
    /// @notice The collar in basis points, live and paused.
    struct Config {
        uint16 collarBps;
        uint16 pausedCollarBps;
    }

    /// @notice The operation lost more against Chainlink's prices than the collar allows.
    error UnfairPrice();

    function check(Valuation memory valuation, Config memory limits) internal pure {
        uint256 collar = valuation.paused ? limits.pausedCollarBps : limits.collarBps;
        if (valuation.lost * TradeMath.BPS > collar * valuation.traded) revert UnfairPrice();
    }
}
