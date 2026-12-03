// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {TradeMath} from "../../core/libraries/TradeMath.sol";
import {Outcome} from "../../interfaces/types/Outcome.sol";

/// @title Rebalance
/// @notice Index Coop's rebalancing rules on the net moves (`packages/domain/src/agents/Rebalance.ts`): trade only
/// when the portfolio has drifted past the band, move each asset toward its target and not past it, get closer to the
/// target mix, and lose no more than the collar.
library Rebalance {
    /// @notice The target mix (cash, then one target per asset of the agent, in its order) and the tolerances, all in
    /// basis points.
    struct Config {
        uint16 cashTargetBps;
        uint16[] targetBps;
        uint16 bandBps;
        uint16 overshootBps;
        uint16 progressBps;
        uint16 collarBps;
    }

    /// @notice A Rebalancer traded while the portfolio is within its band.
    error NotNeeded();
    /// @notice A Rebalancer moved an asset away from its target (`address(0)` is cash).
    error WrongWay(address asset);
    /// @notice A Rebalancer pushed an asset past its target (`address(0)` is cash).
    error Overshoots(address asset);
    /// @notice A Rebalancer's trade didn't bring the portfolio closer to its target mix.
    error NoProgress();
    /// @notice A Rebalancer's trade cost the portfolio more than the collar.
    error LosesValue();

    /// @notice The tolerances are basis points, and the targets and cash make up the whole portfolio: a mix that sums
    /// to less never reaches zero drift.
    function valid(Config memory limits) internal pure returns (bool) {
        uint256 total = limits.cashTargetBps;
        for (uint256 i = 0; i < limits.targetBps.length; ++i) {
            total += limits.targetBps[i];
        }
        return total == TradeMath.BPS && limits.bandBps <= TradeMath.BPS && limits.overshootBps <= TradeMath.BPS
            && limits.progressBps <= TradeMath.BPS && limits.collarBps <= TradeMath.BPS;
    }

    /// @dev Runs in the portfolio scope on priced operations only (the rule set requires it), so every asset held is
    /// among the holdings, priced.
    function check(Outcome memory outcome, Config memory limits) internal pure {
        // Cash, then every asset: one the account never held is worth nothing either side.
        uint256 count = limits.targetBps.length + 1;
        uint256[] memory before = new uint256[](count);
        uint256[] memory afterward = new uint256[](count);
        uint256[] memory targets = new uint256[](count);
        before[0] = TradeMath.valueOf(outcome.cashBefore, outcome.cashPrice, outcome.cashDecimals);
        afterward[0] = TradeMath.valueOf(outcome.cashAfter, outcome.cashPrice, outcome.cashDecimals);
        targets[0] = limits.cashTargetBps;
        for (uint256 i; i < limits.targetBps.length; ++i) {
            targets[i + 1] = limits.targetBps[i];
        }
        for (uint256 i; i < outcome.holdings.length; ++i) {
            uint256 index = outcome.holdings[i].index + 1;
            uint256 price = outcome.holdings[i].price;
            uint256 decimals = outcome.holdings[i].decimals;
            before[index] = TradeMath.valueOf(outcome.holdings[i].before, price, decimals);
            afterward[index] = TradeMath.valueOf(outcome.holdings[i].afterward, price, decimals);
        }

        uint256 driftBefore = TradeMath.drift(before, outcome.totalBefore, targets);
        if (driftBefore < limits.bandBps) revert NotNeeded();

        // Assets first, then cash, which only counts as traded when it moved by more than the overshoot tolerance:
        // selling one asset to buy another passes through cash and may leave a little behind.
        for (uint256 i; i < outcome.holdings.length; ++i) {
            if (outcome.holdings[i].afterward == outcome.holdings[i].before) continue;
            uint256 index = outcome.holdings[i].index + 1;
            _checkAsset(outcome.holdings[i].token, before[index], afterward[index], targets[index], outcome, limits);
        }
        uint256 cashMove = afterward[0] > before[0] ? afterward[0] - before[0] : before[0] - afterward[0];
        if (cashMove * TradeMath.BPS > limits.overshootBps * outcome.totalBefore) {
            _checkAsset(address(0), before[0], afterward[0], targets[0], outcome, limits);
        }

        uint256 driftAfter = TradeMath.drift(afterward, outcome.totalAfter, targets);
        if (driftAfter + limits.progressBps > driftBefore) revert NoProgress();

        if (outcome.totalAfter * TradeMath.BPS < outcome.totalBefore * (TradeMath.BPS - limits.collarBps)) {
            revert LosesValue();
        }
    }

    /// @dev An asset a Rebalancer moved went toward its target, and not past it by more than the tolerance.
    function _checkAsset(
        address asset,
        uint256 valueBefore,
        uint256 valueAfter,
        uint256 target,
        Outcome memory outcome,
        Config memory limits
    ) private pure {
        if (valueAfter == valueBefore) return;

        bool grew = valueAfter > valueBefore;
        uint256 weightBefore = valueBefore * TradeMath.BPS;
        bool underweight = weightBefore < target * outcome.totalBefore;
        bool overweight = weightBefore > target * outcome.totalBefore;
        if ((grew && !underweight) || (!grew && !overweight)) revert WrongWay(asset);

        uint256 tolerance = limits.overshootBps;
        uint256 weightAfter = valueAfter * TradeMath.BPS;
        if (grew && weightAfter > (target + tolerance) * outcome.totalAfter) revert Overshoots(asset);
        if (!grew && target >= tolerance && weightAfter < (target - tolerance) * outcome.totalAfter) {
            revert Overshoots(asset);
        }
    }
}
