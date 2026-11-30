// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {CashReserve} from "../rules/CashReserve.sol";
import {FairPrice} from "../rules/FairPrice.sol";
import {Rebalance} from "../rules/Rebalance.sol";
import {SlippageBudget} from "../rules/SlippageBudget.sol";
import {StockCap} from "../rules/StockCap.sol";
import {StopLossFloor} from "../rules/StopLossFloor.sol";
import {TradeSize} from "../rules/TradeSize.sol";
import {Outcome} from "./Outcome.sol";

/// @notice An agent's configuration for `TradeGuard`: what the owner signs when locking the agent, validated once and
/// packed into a compact byte string the guard reads at fixed offsets on every operation.
/// @dev Layout, in bytes:
/// - 0: version; 1: mode; 2: scope; 3: flags (bit 0: trade on paused prices); 4–7: live price age; 8–11: paused price
///   age; 12: market count; 13: rule count; 14–17: the tradable markets (bit `i`: the agent may trade market `i`);
///   18–49: the agent (`agentKey`);
/// - 40 per market: token (20), Chainlink feed (20);
/// - each rule: its kind (1), then a body whose length the kind and the market count fix (`ruleLength`).
library GuardConfig {
    /// @notice The only layout this version reads.
    uint8 internal constant VERSION = 1;

    /// @notice Only the stocks the agent trades are read, and Chainlink only for those that moved: enough for rules
    /// that judge the trade itself.
    uint8 internal constant TRADED = 0;
    /// @notice Every valued stock is read, and Chainlink for every one held: what rules about the whole portfolio need.
    uint8 internal constant PORTFOLIO = 1;

    uint8 internal constant TRADE_SIZE = 1;
    uint8 internal constant FAIR_PRICE = 2;
    uint8 internal constant STOCK_CAP = 3;
    uint8 internal constant CASH_RESERVE = 4;
    uint8 internal constant STOP_LOSS_FLOOR = 5;
    uint8 internal constant REBALANCE = 6;
    uint8 internal constant SLIPPAGE_BUDGET = 7;

    uint256 internal constant MAX_MARKETS = 32;
    uint256 internal constant HEADER = 50;
    uint256 internal constant MARKET = 40;

    uint256 private constant BPS = 10_000;

    /// @notice A stock the guard values: its token, its Chainlink feed, and whether the agent may trade it. An agent's
    /// markets are listed by token address, ascending: a market's position is its index (the rules' per-stock
    /// settings follow it), and the order lets `pack` refuse a token listed twice in one pass.
    struct Market {
        address token;
        address feed;
        bool tradable;
    }

    /// @notice A rule the guard runs: its kind and `abi.encode` of that rule's `Config`.
    struct Rule {
        uint8 kind;
        bytes config;
    }

    /// @notice What the owner signs, `abi.encode(Init)`. `opaqueSpenders` are the venues whose routes validation can't
    /// read (Kyber's router, 0x's `AllowanceHolder`): listing any requires the rules that bound such a route.
    struct Init {
        uint8 version;
        uint8 mode;
        uint8 scope;
        Outcome.Prices prices;
        Market[] markets;
        Rule[] rules;
        address[] opaqueSpenders;
        bytes32 agent;
    }

    error UnsupportedVersion(uint8 version);
    error InvalidMode(uint8 mode);
    error InvalidScope(uint8 scope);
    /// @notice A live price may not be older than a paused one may.
    error InvalidPriceAges();
    error TooManyMarkets();
    /// @notice A market's token or feed is zero, the token is USDC, or the tokens aren't in ascending order (or one
    /// is listed twice).
    error InvalidMarket(address token);
    /// @notice A rule's kind is unknown or listed twice, or its configuration is out of range.
    error InvalidRule(uint8 kind);
    /// @notice The traded scope can't run a rule about the whole portfolio.
    error ScopeTooNarrow(uint8 kind);
    /// @notice A venue whose routes validation can't read needs this rule.
    error MissingRule(uint8 kind);

    /// @notice Validates `initData` and packs it.
    function pack(bytes calldata initData, address usdc) internal pure returns (bytes memory packed) {
        Init memory init = abi.decode(initData, (Init));
        if (init.version != VERSION) revert UnsupportedVersion(init.version);
        if (init.mode > Outcome.REBALANCE) revert InvalidMode(init.mode);
        if (init.scope > PORTFOLIO) revert InvalidScope(init.scope);
        if (init.prices.liveAge > init.prices.pausedAge) revert InvalidPriceAges();
        _checkMarkets(init.markets, usdc);

        bytes memory rules = _packRules(init.rules, init.scope, init.markets.length);
        // Every venue accepts a minimum out of 1 wei, so the fair price and the trade size bound every agent's trades;
        // an opaque route can also pay its input elsewhere within them, so it needs a budget across trades too.
        _require(init.rules, FAIR_PRICE);
        _require(init.rules, TRADE_SIZE);
        if (init.opaqueSpenders.length != 0) _require(init.rules, SLIPPAGE_BUDGET);

        // A layout, never hashed, so packing dynamic values side by side can't collide; the counts fit a byte (at most
        // 32 markets, and 7 rules, one of each kind).
        // forge-lint: disable-start(unsafe-typecast, encode-packed-collision)
        uint256 count = init.markets.length;
        uint32 tradableMarkets = 0;
        // A word of room past the last market: each address is written as a whole word, and the length is set after.
        bytes memory markets = new bytes(count * MARKET + 32);
        for (uint256 i = 0; i < count; ++i) {
            Market memory listed = init.markets[i];
            if (listed.tradable) tradableMarkets |= uint32(1 << i);
            address token = listed.token;
            address feed = listed.feed;
            assembly ("memory-safe") {
                let position := add(add(markets, 0x20), mul(i, MARKET))
                mstore(position, shl(96, token))
                mstore(add(position, 20), shl(96, feed))
            }
        }
        assembly ("memory-safe") {
            mstore(markets, mul(count, MARKET))
        }

        packed = abi.encodePacked(
            init.version,
            init.mode,
            init.scope,
            init.prices.tradeWhilePaused ? uint8(1) : uint8(0),
            init.prices.liveAge,
            init.prices.pausedAge,
            uint8(init.markets.length),
            uint8(init.rules.length),
            tradableMarkets,
            init.agent,
            markets,
            rules
        );
        // forge-lint: disable-end(unsafe-typecast, encode-packed-collision)
    }

    // Reading a packed configuration: `pack` wrote it, so every offset is in bounds.

    function version(bytes memory packed) internal pure returns (uint8) {
        return _u8(packed, 0);
    }

    function mode(bytes memory packed) internal pure returns (uint8) {
        return _u8(packed, 1);
    }

    function scope(bytes memory packed) internal pure returns (uint8) {
        return _u8(packed, 2);
    }

    function prices(bytes memory packed) internal pure returns (Outcome.Prices memory) {
        return Outcome.Prices({
            tradeWhilePaused: _u8(packed, 3) & 1 == 1, liveAge: _u32(packed, 4), pausedAge: _u32(packed, 8)
        });
    }

    function marketCount(bytes memory packed) internal pure returns (uint256) {
        return _u8(packed, 12);
    }

    function ruleCount(bytes memory packed) internal pure returns (uint256) {
        return _u8(packed, 13);
    }

    /// @notice The markets the agent may trade, a bit each (bit `i` for market `i`).
    function tradable(bytes memory packed) internal pure returns (uint256) {
        return _u32(packed, 14);
    }

    /// @notice The markets the guard reads, a bit each: those the agent trades in the traded scope, every one in the
    /// portfolio scope.
    function marketsRead(bytes memory packed) internal pure returns (uint256) {
        if (scope(packed) == TRADED) return tradable(packed);
        return (1 << marketCount(packed)) - 1;
    }

    function agent(bytes memory packed) internal pure returns (bytes32 value) {
        assembly ("memory-safe") {
            value := mload(add(packed, add(0x20, 18)))
        }
    }

    function market(bytes memory packed, uint256 index) internal pure returns (address token, address feed) {
        uint256 offset = HEADER + index * MARKET;
        return (_address(packed, offset), _address(packed, offset + 20));
    }

    /// @notice Where the first rule starts.
    function firstRule(bytes memory packed) internal pure returns (uint256) {
        return HEADER + marketCount(packed) * MARKET;
    }

    /// @notice The kind of the rule at `offset`, and where the next rule starts.
    function ruleAt(bytes memory packed, uint256 offset) internal pure returns (uint8 kind, uint256 next) {
        kind = _u8(packed, offset);
        next = offset + 1 + ruleLength(kind, marketCount(packed));
    }

    /// @notice How many bytes a rule's body takes.
    function ruleLength(uint8 kind, uint256 markets) internal pure returns (uint256) {
        if (kind == TRADE_SIZE) return 16;
        if (kind == FAIR_PRICE) return 4;
        if (kind == STOCK_CAP || kind == CASH_RESERVE) return 2;
        if (kind == STOP_LOSS_FLOOR) return 8 * markets;
        if (kind == REBALANCE) return 10 + 2 * markets;
        if (kind == SLIPPAGE_BUDGET) return 12;
        return 0;
    }

    // Each rule's body, at `offset` (its kind's byte).

    function tradeSize(bytes memory packed, uint256 offset) internal pure returns (TradeSize.Config memory) {
        return TradeSize.Config(_u64(packed, offset + 1), _u64(packed, offset + 9));
    }

    function fairPrice(bytes memory packed, uint256 offset) internal pure returns (FairPrice.Config memory) {
        return FairPrice.Config(_u16(packed, offset + 1), _u16(packed, offset + 3));
    }

    function stockCap(bytes memory packed, uint256 offset) internal pure returns (StockCap.Config memory) {
        return StockCap.Config(_u16(packed, offset + 1));
    }

    function cashReserve(bytes memory packed, uint256 offset) internal pure returns (CashReserve.Config memory) {
        return CashReserve.Config(_u16(packed, offset + 1));
    }

    function stopLossFloor(bytes memory packed, uint256 offset)
        internal
        pure
        returns (StopLossFloor.Config memory config)
    {
        config.floors = new uint64[](marketCount(packed));
        for (uint256 i = 0; i < config.floors.length; ++i) {
            config.floors[i] = _u64(packed, offset + 1 + 8 * i);
        }
    }

    function rebalance(bytes memory packed, uint256 offset) internal pure returns (Rebalance.Config memory config) {
        config.cashTargetBps = _u16(packed, offset + 1);
        config.bandBps = _u16(packed, offset + 3);
        config.overshootBps = _u16(packed, offset + 5);
        config.progressBps = _u16(packed, offset + 7);
        config.collarBps = _u16(packed, offset + 9);
        config.targetBps = new uint16[](marketCount(packed));
        for (uint256 i = 0; i < config.targetBps.length; ++i) {
            config.targetBps[i] = _u16(packed, offset + 11 + 2 * i);
        }
    }

    function slippageBudget(bytes memory packed, uint256 offset) internal pure returns (SlippageBudget.Config memory) {
        return SlippageBudget.Config(_u64(packed, offset + 1), _u32(packed, offset + 9));
    }

    function _checkMarkets(Market[] memory markets, address usdc) private pure {
        if (markets.length > MAX_MARKETS) revert TooManyMarkets();
        address previous = address(0);
        for (uint256 i = 0; i < markets.length; ++i) {
            Market memory listed = markets[i];
            // Ascending, so above zero and never repeated.
            if (listed.token <= previous || listed.feed == address(0) || listed.token == usdc) {
                revert InvalidMarket(listed.token);
            }
            previous = listed.token;
        }
    }

    /// @dev Validates each rule's configuration and packs it after its kind.
    function _packRules(Rule[] memory rules, uint8 scope_, uint256 markets) private pure returns (bytes memory packed) {
        for (uint256 i = 0; i < rules.length; ++i) {
            uint8 kind = rules[i].kind;
            for (uint256 j = 0; j < i; ++j) {
                if (rules[j].kind == kind) revert InvalidRule(kind);
            }
            if (scope_ == TRADED && (kind == STOCK_CAP || kind == CASH_RESERVE || kind == REBALANCE)) {
                revert ScopeTooNarrow(kind);
            }
            // A layout, never hashed.
            // forge-lint: disable-next-line(encode-packed-collision)
            packed = abi.encodePacked(packed, kind, _packBody(kind, rules[i].config, markets));
        }
    }

    function _packBody(uint8 kind, bytes memory config, uint256 markets) private pure returns (bytes memory) {
        if (kind == TRADE_SIZE) {
            TradeSize.Config memory c = abi.decode(config, (TradeSize.Config));
            if (c.minTrade > c.maxTrade) revert InvalidRule(kind);
            return abi.encodePacked(c.minTrade, c.maxTrade);
        }
        if (kind == FAIR_PRICE) {
            FairPrice.Config memory c = abi.decode(config, (FairPrice.Config));
            if (c.collarBps > BPS || c.pausedCollarBps > BPS) revert InvalidRule(kind);
            return abi.encodePacked(c.collarBps, c.pausedCollarBps);
        }
        if (kind == STOCK_CAP) {
            StockCap.Config memory c = abi.decode(config, (StockCap.Config));
            if (c.maxBps > BPS) revert InvalidRule(kind);
            return abi.encodePacked(c.maxBps);
        }
        if (kind == CASH_RESERVE) {
            CashReserve.Config memory c = abi.decode(config, (CashReserve.Config));
            if (c.minBps > BPS) revert InvalidRule(kind);
            return abi.encodePacked(c.minBps);
        }
        if (kind == STOP_LOSS_FLOOR) {
            StopLossFloor.Config memory c = abi.decode(config, (StopLossFloor.Config));
            if (c.floors.length != markets) revert InvalidRule(kind);
            bytes memory body;
            for (uint256 i = 0; i < markets; ++i) {
                body = abi.encodePacked(body, c.floors[i]);
            }
            return body;
        }
        if (kind == REBALANCE) return _packRebalance(abi.decode(config, (Rebalance.Config)), markets);
        if (kind == SLIPPAGE_BUDGET) {
            SlippageBudget.Config memory c = abi.decode(config, (SlippageBudget.Config));
            if (c.window == 0) revert InvalidRule(kind);
            return abi.encodePacked(c.budgetUsdc, c.window);
        }
        revert InvalidRule(kind);
    }

    function _packRebalance(Rebalance.Config memory c, uint256 markets) private pure returns (bytes memory body) {
        bool inRange = c.cashTargetBps <= BPS && c.bandBps <= BPS && c.overshootBps <= BPS && c.progressBps <= BPS
            && c.collarBps <= BPS;
        if (!inRange || c.targetBps.length != markets) revert InvalidRule(REBALANCE);
        body = abi.encodePacked(c.cashTargetBps, c.bandBps, c.overshootBps, c.progressBps, c.collarBps);
        // The targets and cash make up the whole portfolio: a mix that sums to less never reaches zero drift.
        uint256 total = c.cashTargetBps;
        for (uint256 i = 0; i < markets; ++i) {
            if (c.targetBps[i] > BPS) revert InvalidRule(REBALANCE);
            total += c.targetBps[i];
            body = abi.encodePacked(body, c.targetBps[i]);
        }
        if (total != BPS) revert InvalidRule(REBALANCE);
    }

    function _require(Rule[] memory rules, uint8 kind) private pure {
        for (uint256 i = 0; i < rules.length; ++i) {
            if (rules[i].kind == kind) return;
        }
        revert MissingRule(kind);
    }

    // forge-lint: disable-start(unsafe-typecast)
    // Each read takes the field's width from the top of the word at its offset.

    function _word(bytes memory packed, uint256 offset) private pure returns (uint256 value) {
        assembly ("memory-safe") {
            value := mload(add(add(packed, 0x20), offset))
        }
    }

    function _u8(bytes memory packed, uint256 offset) private pure returns (uint8) {
        return uint8(_word(packed, offset) >> 248);
    }

    function _u16(bytes memory packed, uint256 offset) private pure returns (uint16) {
        return uint16(_word(packed, offset) >> 240);
    }

    function _u32(bytes memory packed, uint256 offset) private pure returns (uint32) {
        return uint32(_word(packed, offset) >> 224);
    }

    function _u64(bytes memory packed, uint256 offset) private pure returns (uint64) {
        return uint64(_word(packed, offset) >> 192);
    }

    function _address(bytes memory packed, uint256 offset) private pure returns (address) {
        return address(uint160(_word(packed, offset) >> 96));
    }

    // forge-lint: disable-end(unsafe-typecast)
}
