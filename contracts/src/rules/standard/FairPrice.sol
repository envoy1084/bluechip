// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {TradeMath} from "../../core/libraries/TradeMath.sol";
import {Outcome} from "../../interfaces/types/Outcome.sol";

/// @title FairPrice
/// @notice The whole operation loses at most the collar of what it traded, against the prices: a tighter collar while
/// a traded price is paused (a closed market). An unpriced operation passes: there is no price to be fair to.
library FairPrice {
    /// @notice The collar in basis points, live and paused.
    struct Config {
        uint16 collarBps;
        uint16 pausedCollarBps;
    }

    /// @notice The operation lost more against the prices than the collar allows.
    error UnfairPrice();

    function valid(Config memory limits) internal pure returns (bool) {
        return limits.collarBps <= TradeMath.BPS && limits.pausedCollarBps <= TradeMath.BPS;
    }

    function check(Outcome memory outcome, Config memory limits) internal pure {
        if (!outcome.priced) return;
        uint256 collar = outcome.paused ? limits.pausedCollarBps : limits.collarBps;
        if (outcome.lost * TradeMath.BPS > collar * outcome.traded) revert UnfairPrice();
    }
}
