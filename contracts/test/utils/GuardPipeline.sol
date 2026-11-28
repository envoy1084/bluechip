// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {Outcome} from "../../src/lib/Outcome.sol";
import {Valuation} from "../../src/lib/Valuation.sol";
import {CashReserve} from "../../src/rules/CashReserve.sol";
import {FairPrice} from "../../src/rules/FairPrice.sol";
import {Rebalance} from "../../src/rules/Rebalance.sol";
import {SlippageBudget} from "../../src/rules/SlippageBudget.sol";
import {StockCap} from "../../src/rules/StockCap.sol";
import {TradeSize} from "../../src/rules/TradeSize.sol";

/// @notice One operation as the shared vectors (`test/vectors.json`) describe it: every setting of every rule, the
/// account's cash and stocks before and after, and its slippage ledger.
library GuardVector {
    struct Settings {
        uint8 mode;
        bool tradeWhilePaused;
        uint16 collarBps;
        uint16 pausedCollarBps;
        uint32 liveAge;
        uint32 pausedAge;
        uint64 minTradeUsd;
        uint64 maxTradeUsd;
        uint16 maxInOneStockBps;
        uint16 cashReserveBps;
        uint64 slippageBudgetUsd;
        uint32 slippageWindow;
        uint16 bandBps;
        uint16 overshootBps;
        uint16 progressBps;
        uint16 cashTargetBps;
    }

    struct Stock {
        address token;
        bool allowed;
        uint16 targetBps;
        uint256 balanceBefore;
        uint256 balanceAfter;
        int256 price;
        uint256 updatedAt;
    }

    struct Input {
        Settings settings;
        uint256 cashBefore;
        uint256 cashAfter;
        Stock[] stocks;
        uint256 slippageUsed;
        uint256 slippageUpdatedAt;
        uint256 time;
    }
}

/// @notice `TradeGuard`'s checks without a chain: `Outcome`, then the rules in the order a full session runs them
/// (trade size, fair price, stock cap, cash reserve, rebalance for a Rebalancer, slippage budget).
contract GuardPipeline {
    /// @notice Whether a stock moved, and the slippage ledger's new loss; reverts with the first broken rule.
    function check(GuardVector.Input memory input) public pure returns (bool traded, uint256 slippageUsed) {
        GuardVector.Settings memory s = input.settings;
        (bool moved, Valuation memory valuation) = Outcome.value(outcome(input));
        if (!moved) return (false, input.slippageUsed);

        TradeSize.check(valuation, TradeSize.Config(s.minTradeUsd, s.maxTradeUsd));
        FairPrice.check(valuation, FairPrice.Config(s.collarBps, s.pausedCollarBps));
        StockCap.check(valuation, StockCap.Config(s.maxInOneStockBps));
        CashReserve.check(valuation, CashReserve.Config(s.cashReserveBps));
        if (s.mode == Outcome.REBALANCE) Rebalance.check(valuation, rebalanceConfig(input));
        uint256 used = SlippageBudget.charge(
            input.slippageUsed,
            input.slippageUpdatedAt,
            valuation,
            SlippageBudget.Config(s.slippageBudgetUsd, s.slippageWindow)
        );
        return (true, used);
    }

    function checkEncoded(bytes calldata input) external pure returns (bool traded, uint256 slippageUsed) {
        return check(abi.decode(input, (GuardVector.Input)));
    }

    function rebalanceConfig(GuardVector.Input memory input) public pure returns (Rebalance.Config memory config) {
        GuardVector.Settings memory s = input.settings;
        config.cashTargetBps = s.cashTargetBps;
        config.targetBps = new uint16[](input.stocks.length);
        for (uint256 i = 0; i < input.stocks.length; ++i) {
            config.targetBps[i] = input.stocks[i].targetBps;
        }
        config.bandBps = s.bandBps;
        config.overshootBps = s.overshootBps;
        config.progressBps = s.progressBps;
        config.collarBps = s.collarBps;
    }

    /// @notice The vector as `Outcome`'s input, each stock at its position.
    function outcome(GuardVector.Input memory input) public pure returns (Outcome.Input memory result) {
        GuardVector.Settings memory s = input.settings;
        result.mode = s.mode;
        result.prices = Outcome.Prices(s.tradeWhilePaused, s.liveAge, s.pausedAge);
        result.cashBefore = input.cashBefore;
        result.cashAfter = input.cashAfter;
        result.time = input.time;
        result.stocks = new Outcome.Stock[](input.stocks.length);
        for (uint256 i = 0; i < input.stocks.length; ++i) {
            GuardVector.Stock memory stock = input.stocks[i];
            result.stocks[i] = Outcome.Stock(
                i, stock.token, stock.allowed, stock.balanceBefore, stock.balanceAfter, stock.price, stock.updatedAt
            );
        }
    }
}
