// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {TradeMath} from "../core/libraries/TradeMath.sol";
import {IERC165} from "../interfaces/IERC165.sol";
import {
    BOUNDS_LOSS,
    BOUNDS_UNITS,
    IRuleSet,
    NEEDS_ALL_PRICED,
    NEEDS_PORTFOLIO,
    NEEDS_TRADABLE_PRICED
} from "../interfaces/IRuleSet.sol";
import {Outcome} from "../interfaces/types/Outcome.sol";
import {CashReserve} from "./standard/CashReserve.sol";
import {FairPrice} from "./standard/FairPrice.sol";
import {Rebalance} from "./standard/Rebalance.sol";
import {SlippageBudget} from "./standard/SlippageBudget.sol";
import {StockCap} from "./standard/StockCap.sol";
import {StopLossFloor} from "./standard/StopLossFloor.sol";
import {TradeSize} from "./standard/TradeSize.sol";
import {UnitLimits} from "./standard/UnitLimits.sol";

/// @title StandardRules
/// @notice bluechip's rules, in one set run by one call: trade size, fair price, stock cap, cash reserve, stop-loss
/// floor, rebalance, slippage budget and unit limits. An agent lists the ones it keeps, each at most once, run in the
/// order listed; the first broken one reverts with its own error. None is required here: what an agent must keep
/// follows from its venues and assets (`TradeGuard`).
/// @dev Rules, packed: per rule its kind (1 byte), its body's length (2), its body, each field big-endian. Bodies,
/// with `n` the agent's asset count:
/// - `TRADE_SIZE`: smallest (16), largest (16), USD × 1e18;
/// - `FAIR_PRICE`: collar (2), paused collar (2), basis points;
/// - `STOCK_CAP`: most of one asset (2); `CASH_RESERVE`: least cash (2), basis points;
/// - `STOP_LOSS_FLOOR`: a floor per asset (16 each, USD × 1e18 per whole token);
/// - `REBALANCE`: cash target, band, overshoot, progress, collar (2 each), then a target per asset (2 each);
/// - `SLIPPAGE_BUDGET`: budget (16, USD × 1e18), window (4, seconds);
/// - `UNIT_LIMITS`: per asset the most units per operation (16 each), then per asset the most per day (16 each).
/// Ledgers are keyed by the calling guard, the agent under its session's multiplexer (`key`) and the account: a
/// caller can only write its own.
contract StandardRules is IRuleSet {
    /// @inheritdoc IERC165
    function supportsInterface(bytes4 interfaceId) external pure returns (bool) {
        return interfaceId == type(IRuleSet).interfaceId || interfaceId == type(IERC165).interfaceId;
    }

    uint8 public constant TRADE_SIZE = 1;
    uint8 public constant FAIR_PRICE = 2;
    uint8 public constant STOCK_CAP = 3;
    uint8 public constant CASH_RESERVE = 4;
    uint8 public constant STOP_LOSS_FLOOR = 5;
    uint8 public constant REBALANCE = 6;
    uint8 public constant SLIPPAGE_BUDGET = 7;
    uint8 public constant UNIT_LIMITS = 8;

    /// @notice A rule's kind is unknown or listed twice, its body's length is wrong, or its settings are out of range.
    error InvalidRule(uint8 kind);

    /// @dev Each slippage ledger: `updatedAt << 128 | used`.
    mapping(address guard => mapping(bytes32 key => mapping(address account => uint256))) internal $slippage;
    /// @dev Each asset's unit ledger, by its token (a change of the agent's asset list keeps it): `day << 128 | used`.
    mapping(address guard => mapping(bytes32 key => mapping(address token => mapping(address account => uint256))))
        internal $units;

    /// @inheritdoc IRuleSet
    function validate(bytes calldata rules, AssetInfo[] calldata assets, uint8)
        external
        pure
        returns (uint256 needs, uint256 bounds)
    {
        uint256 n = assets.length;
        uint256 seen = 0;
        uint256 offset = 0;
        while (offset < rules.length) {
            if (rules.length - offset < 3) revert InvalidRule(0);
            uint8 kind = uint8(rules[offset]);
            uint256 length = uint16(bytes2(rules[offset + 1:offset + 3]));
            uint256 body = offset + 3;
            if (kind == 0 || kind > UNIT_LIMITS || seen & (1 << kind) != 0 || rules.length - body < length) {
                revert InvalidRule(kind);
            }
            seen |= 1 << kind;
            if (length != _length(kind, n) || !_valid(kind, rules[body:body + length], n)) revert InvalidRule(kind);

            if (kind == STOCK_CAP || kind == CASH_RESERVE || kind == REBALANCE) {
                needs |= NEEDS_PORTFOLIO | NEEDS_ALL_PRICED;
            }
            if (kind == STOP_LOSS_FLOOR) needs |= NEEDS_TRADABLE_PRICED;
            // Fair price and rebalance judge one operation at a time, which an agent repeats as often as it likes; only
            // the slippage budget's ledger bounds loss across operations.
            if (kind == SLIPPAGE_BUDGET) bounds |= BOUNDS_LOSS;
            if (kind == UNIT_LIMITS) bounds |= BOUNDS_UNITS;
            offset = body + length;
        }
    }

    /// @inheritdoc IRuleSet
    function check(bytes32 key, address account, bytes calldata rules, Outcome calldata outcome) external {
        Outcome memory judged = outcome;
        uint256 offset = 0;
        while (offset < rules.length) {
            uint8 kind = uint8(rules[offset]);
            uint256 length = uint16(bytes2(rules[offset + 1:offset + 3]));
            bytes calldata body = rules[offset + 3:offset + 3 + length];
            _run(kind, body, key, account, judged);
            offset += 3 + length;
        }
    }

    /// @notice What the agent has lost to prices, as of when its ledger was last written by `guard`.
    function slippageLedger(address guard, bytes32 key, address account)
        external
        view
        returns (uint256 used, uint256 updatedAt)
    {
        uint256 word = $slippage[guard][key][account];
        // The low half of a ledger word is the amount.
        // forge-lint: disable-next-line(unsafe-typecast)
        return (uint128(word), word >> 128);
    }

    /// @notice How much of `token` the agent has moved on the UTC day `day`.
    function unitsMoved(address guard, bytes32 key, address token, address account, uint256 day)
        external
        view
        returns (uint256)
    {
        uint256 word = $units[guard][key][token][account];
        // The low half of a ledger word is the amount.
        // forge-lint: disable-next-line(unsafe-typecast)
        return word >> 128 == day ? uint128(word) : 0;
    }

    /// @inheritdoc IRuleSet
    /// @dev Carries the slippage budget's ledger (decayed to now by this agent's window, from both sides) and each
    /// token's unit ledger for today, when the agent's rules have them. `from` is read as a `StandardRules`.
    function carry(
        bytes32 key,
        address account,
        bytes calldata rules,
        address from,
        address fromGuard,
        bytes32 fromKey,
        address[] calldata tokens
    ) external {
        uint256 offset = 0;
        while (offset < rules.length) {
            uint8 kind = uint8(rules[offset]);
            uint256 length = uint16(bytes2(rules[offset + 1:offset + 3]));
            bytes calldata body = rules[offset + 3:offset + 3 + length];
            if (kind == SLIPPAGE_BUDGET) {
                _carrySlippage(key, account, _u32(body, 16), StandardRules(from), fromGuard, fromKey);
            }
            if (kind == UNIT_LIMITS) _carryUnits(key, account, StandardRules(from), fromGuard, fromKey, tokens);
            offset += 3 + length;
        }
    }

    function _carrySlippage(
        bytes32 key,
        address account,
        uint256 window,
        StandardRules from,
        address fromGuard,
        bytes32 fromKey
    ) private {
        (uint256 theirs, uint256 theirsAt) = from.slippageLedger(fromGuard, fromKey, account);
        // An answer past a ledger amount's 128 bits counts as the most it can hold: it may only tighten the ledger,
        // never reach the time packed above the amount.
        if (theirs > type(uint128).max) theirs = type(uint128).max;
        uint256 word = $slippage[msg.sender][key][account];
        // The low half of a ledger word is the amount.
        // forge-lint: disable-next-line(unsafe-typecast)
        uint256 ours = TradeMath.decayed(uint128(word), word >> 128, block.timestamp, window);
        uint256 carried = TradeMath.decayed(theirs, theirsAt, block.timestamp, window);
        if (carried > ours) $slippage[msg.sender][key][account] = block.timestamp << 128 | carried;
    }

    function _carryUnits(
        bytes32 key,
        address account,
        StandardRules from,
        address fromGuard,
        bytes32 fromKey,
        address[] calldata tokens
    ) private {
        uint256 day = block.timestamp / UnitLimits.DAY;
        for (uint256 i; i < tokens.length; ++i) {
            uint256 theirs = from.unitsMoved(fromGuard, fromKey, tokens[i], account, day);
            if (theirs > type(uint128).max) theirs = type(uint128).max;
            mapping(address => uint256) storage ledger = $units[msg.sender][key][tokens[i]];
            uint256 word = ledger[account];
            // The low half of a ledger word is the amount; a day number, read from the clock as every day ledger is.
            // forge-lint: disable-next-line(unsafe-typecast, block-timestamp)
            uint256 ours = word >> 128 == day ? uint128(word) : 0;
            if (theirs > ours) ledger[account] = day << 128 | theirs;
        }
    }

    function _run(uint8 kind, bytes calldata body, bytes32 key, address account, Outcome memory outcome) private {
        if (kind == TRADE_SIZE) {
            TradeSize.check(outcome, TradeSize.Config(_u128(body, 0), _u128(body, 16)));
        } else if (kind == FAIR_PRICE) {
            FairPrice.check(outcome, FairPrice.Config(_u16(body, 0), _u16(body, 2)));
        } else if (kind == STOCK_CAP) {
            if (outcome.priced) StockCap.check(outcome, StockCap.Config(_u16(body, 0)));
        } else if (kind == CASH_RESERVE) {
            if (outcome.priced) CashReserve.check(outcome, CashReserve.Config(_u16(body, 0)));
        } else if (kind == STOP_LOSS_FLOOR) {
            if (outcome.priced) StopLossFloor.check(outcome, StopLossFloor.Config(_u128s(body, 0, body.length / 16)));
        } else if (kind == REBALANCE) {
            if (outcome.priced) Rebalance.check(outcome, _rebalance(body));
        } else if (kind == SLIPPAGE_BUDGET) {
            // Written only when the operation lost something: each write decays the whole ledger and rounds up, so
            // rewriting it on every lossless trade would compound the decay and slow it past the window.
            if (!outcome.priced || outcome.lost == 0) return;
            uint256 word = $slippage[msg.sender][key][account];
            uint256 used = SlippageBudget.charge(
                // The low half of a ledger word is the amount.
                // forge-lint: disable-next-line(unsafe-typecast)
                uint128(word),
                word >> 128,
                outcome,
                SlippageBudget.Config(_u128(body, 0), _u32(body, 16))
            );
            $slippage[msg.sender][key][account] = outcome.time << 128 | used;
        } else {
            _chargeUnits(body, key, account, outcome);
        }
    }

    function _chargeUnits(bytes calldata body, bytes32 key, address account, Outcome memory outcome) private {
        uint256 n = body.length / 32;
        for (uint256 i; i < outcome.holdings.length; ++i) {
            uint256 amount = UnitLimits.moved(outcome, i);
            if (amount == 0) continue;
            uint256 index = outcome.holdings[i].index;
            mapping(address => uint256) storage ledger = $units[msg.sender][key][outcome.holdings[i].token];
            ledger[account] = UnitLimits.charge(
                ledger[account],
                amount,
                outcome.time,
                _u128(body, 16 * index),
                _u128(body, 16 * (n + index)),
                outcome.holdings[i].token
            );
        }
    }

    /// @dev How long `kind`'s body is for an agent with `n` assets.
    function _length(uint8 kind, uint256 n) private pure returns (uint256) {
        if (kind == TRADE_SIZE) return 32;
        if (kind == FAIR_PRICE) return 4;
        if (kind == STOCK_CAP || kind == CASH_RESERVE) return 2;
        if (kind == STOP_LOSS_FLOOR) return 16 * n;
        if (kind == REBALANCE) return 10 + 2 * n;
        if (kind == SLIPPAGE_BUDGET) return 20;
        return 32 * n;
    }

    function _valid(uint8 kind, bytes calldata body, uint256 n) private pure returns (bool) {
        if (kind == TRADE_SIZE) return TradeSize.valid(TradeSize.Config(_u128(body, 0), _u128(body, 16)));
        if (kind == FAIR_PRICE) return FairPrice.valid(FairPrice.Config(_u16(body, 0), _u16(body, 2)));
        if (kind == STOCK_CAP) return StockCap.valid(StockCap.Config(_u16(body, 0)));
        if (kind == CASH_RESERVE) return CashReserve.valid(CashReserve.Config(_u16(body, 0)));
        if (kind == REBALANCE) return Rebalance.valid(_rebalance(body));
        if (kind == SLIPPAGE_BUDGET) {
            return SlippageBudget.valid(SlippageBudget.Config(_u128(body, 0), _u32(body, 16)));
        }
        if (kind == UNIT_LIMITS) {
            for (uint256 i; i < n; ++i) {
                if (_u128(body, 16 * i) > _u128(body, 16 * (n + i))) return false;
            }
        }
        // A stop-loss floor of any value is a choice: 0 never sells.
        return true;
    }

    function _rebalance(bytes calldata body) private pure returns (Rebalance.Config memory config) {
        config.cashTargetBps = _u16(body, 0);
        config.bandBps = _u16(body, 2);
        config.overshootBps = _u16(body, 4);
        config.progressBps = _u16(body, 6);
        config.collarBps = _u16(body, 8);
        uint256 n = (body.length - 10) / 2;
        config.targetBps = new uint16[](n);
        for (uint256 i; i < n; ++i) {
            config.targetBps[i] = _u16(body, 10 + 2 * i);
        }
    }

    function _u128s(bytes calldata body, uint256 offset, uint256 count) private pure returns (uint128[] memory values) {
        values = new uint128[](count);
        for (uint256 i; i < count; ++i) {
            values[i] = _u128(body, offset + 16 * i);
        }
    }

    function _u16(bytes calldata body, uint256 offset) private pure returns (uint16) {
        return uint16(bytes2(body[offset:offset + 2]));
    }

    function _u32(bytes calldata body, uint256 offset) private pure returns (uint32) {
        return uint32(bytes4(body[offset:offset + 4]));
    }

    function _u128(bytes calldata body, uint256 offset) private pure returns (uint128) {
        return uint128(bytes16(body[offset:offset + 16]));
    }
}
