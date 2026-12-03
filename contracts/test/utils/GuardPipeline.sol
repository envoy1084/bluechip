// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {AgentConfig} from "../../src/core/libraries/AgentConfig.sol";
import {Moves} from "../../src/core/libraries/Moves.sol";
import {Prices} from "../../src/core/libraries/Prices.sol";
import {Value} from "../../src/core/libraries/Value.sol";
import {Outcome} from "../../src/interfaces/types/Outcome.sol";
import {CashReserve} from "../../src/rules/standard/CashReserve.sol";
import {FairPrice} from "../../src/rules/standard/FairPrice.sol";
import {Rebalance} from "../../src/rules/standard/Rebalance.sol";
import {SlippageBudget} from "../../src/rules/standard/SlippageBudget.sol";
import {StockCap} from "../../src/rules/standard/StockCap.sol";
import {TradeSize} from "../../src/rules/standard/TradeSize.sol";

/// @notice One operation as the shared vectors (`test/vectors.json`) describe it: every setting of every rule, the
/// account's cash and stocks before and after, and its slippage ledger. Frozen in the units it was written in: dollars
/// with USDC's 6 decimals, prices with Chainlink's 8, shares with 8; `GuardPipeline` converts.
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

/// @notice `TradeGuard`'s checks without a chain, on a vector: `Judge` (every stock listed is measured and priced,
/// as in the portfolio scope), then `StandardRules`' rules in the order a full session runs them (trade size, fair
/// price, stock cap, cash reserve, rebalance for a Rebalancer, slippage budget).
contract GuardPipeline {
    /// @dev The vectors' mode for a Rebalancer, which the guard runs as both ways with the rebalance rule.
    uint8 internal constant REBALANCER = 3;
    /// @dev USDC units (1e6) to USD × 1e18, and Chainlink's 8-decimal prices to 18.
    uint256 internal constant DOLLARS = 1e12;
    uint256 internal constant PRICE = 1e10;

    /// @notice Whether a stock moved, and the slippage ledger's new loss (USD × 1e18); reverts with the first broken
    /// rule.
    function check(GuardVector.Input memory input) public pure returns (bool traded, uint256 slippageUsed) {
        GuardVector.Settings memory s = input.settings;
        Moves.Input memory judged = judgeInput(input);
        (uint256 moved, bool priced) = Moves.check(judged);
        if (moved == 0) return (false, input.slippageUsed * DOLLARS);
        Outcome memory outcome = Value.outcomeOf(judged, priced);

        TradeSize.check(outcome, TradeSize.Config(uint128(s.minTradeUsd * DOLLARS), uint128(s.maxTradeUsd * DOLLARS)));
        FairPrice.check(outcome, FairPrice.Config(s.collarBps, s.pausedCollarBps));
        StockCap.check(outcome, StockCap.Config(s.maxInOneStockBps));
        CashReserve.check(outcome, CashReserve.Config(s.cashReserveBps));
        if (s.mode == REBALANCER) Rebalance.check(outcome, rebalanceConfig(input));
        uint256 used = SlippageBudget.charge(
            input.slippageUsed * DOLLARS,
            input.slippageUpdatedAt,
            outcome,
            SlippageBudget.Config(uint128(s.slippageBudgetUsd * DOLLARS), s.slippageWindow)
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

    /// @notice The vector as `Judge`'s input: USDC at $1, each stock a US equity on an 8-decimal feed, at its position.
    function judgeInput(GuardVector.Input memory input) public pure returns (Moves.Input memory result) {
        GuardVector.Settings memory s = input.settings;
        result.mode = s.mode == REBALANCER ? AgentConfig.BOTH : s.mode;
        result.prices = AgentConfig.Prices(s.tradeWhilePaused, s.liveAge, s.pausedAge);
        result.portfolio = true;
        result.cashBefore = input.cashBefore;
        result.cashAfter = input.cashAfter;
        result.cashDecimals = 6;
        result.cashPrice = 1e18;
        // Unpriced cash: a dollar, now.
        (result.cashUpdatedAt, result.cashOpen) = (input.time, true);
        result.time = input.time;
        result.assets = new Moves.Asset[](input.stocks.length);
        for (uint256 i = 0; i < input.stocks.length; ++i) {
            GuardVector.Stock memory stock = input.stocks[i];
            result.assets[i] = Moves.Asset({
                index: i,
                token: stock.token,
                decimals: 8,
                priced: true,
                tradable: stock.allowed,
                flags: 0,
                before: stock.balanceBefore,
                afterward: stock.balanceAfter, // A feed's answer of 0 or below is no price.
                // forge-lint: disable-next-line(unsafe-typecast)
                price: stock.price > 0 ? uint256(stock.price) * PRICE : 0,
                updatedAt: stock.updatedAt,
                open: !Prices.weekend(input.time)
            });
        }
    }
}
