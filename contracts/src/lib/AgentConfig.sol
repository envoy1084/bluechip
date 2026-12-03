// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

/// @notice An agent's configuration: what the account's owner signs when locking or changing the agent, packed into
/// one versioned byte string `TradeGuard` stores once and reads on every check. It points at a catalog and picks the
/// agent's assets and venues from it by index; its rule sets judge the outcome.
/// @dev Layout, in bytes:
/// - 0: `VERSION`; 1: mode; 2: scope; 3: flags (bit 0: trade on paused prices); 4–7: live price age; 8–11: paused price
///   age; 12: most legs per operation; 13: asset count; 14: venue count; 15: rule set count; 16–35: catalog; 36–55:
///   the hook whose budget ledger validation reads; 56–87: the agent (`agentKey`); 88–91: tradable assets (bit `i`: the
///   agent's `i`th asset); 92–107: most cash per operation; 108–123: daily cash budget; 124–125: the agent's lane (the
///   last two bytes of its operations' nonce key);
/// - one byte per asset: its index in the catalog, ascending;
/// - one byte per venue: its index in the catalog, ascending;
/// - per rule set: its address (20), the length of its rules (2), its rules.
/// Pure, so every rule of the layout is tested without a chain; `TradeGuard` checks it against the catalog.
library AgentConfig {
    /// @notice The first byte of every configuration: also tells it from a catalog.
    uint8 internal constant VERSION = 0xA2;

    uint8 internal constant BUY = 0;
    uint8 internal constant SELL = 1;
    uint8 internal constant BOTH = 2;

    /// @notice Only the assets the agent trades are measured: enough for rules about the trade itself.
    uint8 internal constant TRADED = 0;
    /// @notice Every asset of the agent is measured: what rules about the whole portfolio need.
    uint8 internal constant PORTFOLIO = 1;

    uint256 internal constant MAX_ASSETS = 32;
    uint256 internal constant MAX_VENUES = 16;
    uint256 internal constant MAX_RULE_SETS = 4;
    uint256 internal constant MAX_LEGS = 8;
    uint256 internal constant HEADER = 126;

    /// @notice How old a price may be: live, and paused (a closed market, a stale feed), and whether the agent trades
    /// on a paused price.
    struct Prices {
        bool tradeWhilePaused;
        uint32 liveAge;
        uint32 pausedAge;
    }

    /// @notice A rule set and the agent's rules in it, encoded as that set reads them.
    struct RuleSet {
        address ruleSet;
        bytes rules;
    }

    /// @notice What the owner signs, `abi.encode(Init)`.
    struct Init {
        uint8 version;
        address catalog;
        address hook;
        bytes32 agent;
        uint16 lane;
        uint8 mode;
        uint8 scope;
        Prices prices;
        uint8 maxLegs;
        uint8[] assets;
        uint32 tradable;
        uint8[] venues;
        uint128 maxCashIn;
        uint128 dailyCash;
        RuleSet[] ruleSets;
    }

    error UnsupportedVersion(uint8 version);
    error InvalidMode(uint8 mode);
    error InvalidScope(uint8 scope);
    /// @notice A live price may not be older than a paused one may.
    error InvalidPriceAges();
    /// @notice The most legs per operation is 0 or above `MAX_LEGS`.
    error InvalidMaxLegs(uint8 maxLegs);
    /// @notice More assets, venues or rule sets than the guard reads, or a rule set's rules too long.
    error TooManyEntries();
    /// @notice Assets or venues aren't strictly ascending catalog indices.
    error NotAscending();
    /// @notice A tradable bit names no asset of the agent.
    error InvalidTradable(uint32 tradable);
    /// @notice A rule set is the zero address or listed twice.
    error InvalidRuleSet(address ruleSet);

    /// @notice Validates `initData`'s shape and packs it; returns the decoded `Init` too, for the checks against the
    /// catalog and the rule sets.
    function pack(bytes calldata initData) internal pure returns (bytes memory packed, Init memory init) {
        init = abi.decode(initData, (Init));
        if (init.version != VERSION) revert UnsupportedVersion(init.version);
        if (init.mode > BOTH) revert InvalidMode(init.mode);
        if (init.scope > PORTFOLIO) revert InvalidScope(init.scope);
        if (init.prices.liveAge > init.prices.pausedAge) revert InvalidPriceAges();
        if (init.maxLegs == 0 || init.maxLegs > MAX_LEGS) revert InvalidMaxLegs(init.maxLegs);
        if (init.assets.length > MAX_ASSETS || init.venues.length > MAX_VENUES || init.ruleSets.length > MAX_RULE_SETS) revert TooManyEntries();
        _checkAscending(init.assets);
        _checkAscending(init.venues);
        if (init.assets.length < 32 && init.tradable >> init.assets.length != 0) revert InvalidTradable(init.tradable);

        // A layout, never hashed; every count fits a byte (checked above).
        // forge-lint: disable-start(unsafe-typecast, encode-packed-collision)
        packed = abi.encodePacked(
            abi.encodePacked(
                VERSION,
                init.mode,
                init.scope,
                init.prices.tradeWhilePaused ? uint8(1) : uint8(0),
                init.prices.liveAge,
                init.prices.pausedAge,
                init.maxLegs,
                uint8(init.assets.length),
                uint8(init.venues.length),
                uint8(init.ruleSets.length)
            ),
            init.catalog,
            init.hook,
            init.agent,
            init.tradable,
            init.maxCashIn,
            init.dailyCash,
            init.lane,
            _bytes(init.assets),
            _bytes(init.venues)
        );
        for (uint256 i; i < init.ruleSets.length; ++i) {
            RuleSet memory listed = init.ruleSets[i];
            if (listed.ruleSet == address(0)) revert InvalidRuleSet(address(0));
            for (uint256 j; j < i; ++j) {
                if (init.ruleSets[j].ruleSet == listed.ruleSet) revert InvalidRuleSet(listed.ruleSet);
            }
            if (listed.rules.length > type(uint16).max) revert TooManyEntries();
            packed = abi.encodePacked(packed, listed.ruleSet, uint16(listed.rules.length), listed.rules);
        }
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

    function prices(bytes memory packed) internal pure returns (Prices memory) {
        return Prices({tradeWhilePaused: _u8(packed, 3) & 1 == 1, liveAge: _u32(packed, 4), pausedAge: _u32(packed, 8)});
    }

    function maxLegs(bytes memory packed) internal pure returns (uint256) {
        return _u8(packed, 12);
    }

    function assetCount(bytes memory packed) internal pure returns (uint256) {
        return _u8(packed, 13);
    }

    function venueCount(bytes memory packed) internal pure returns (uint256) {
        return _u8(packed, 14);
    }

    function ruleSetCount(bytes memory packed) internal pure returns (uint256) {
        return _u8(packed, 15);
    }

    function catalog(bytes memory packed) internal pure returns (address) {
        return _address(packed, 16);
    }

    function hook(bytes memory packed) internal pure returns (address) {
        return _address(packed, 36);
    }

    function agent(bytes memory packed) internal pure returns (bytes32 value) {
        assembly ("memory-safe") {
            value := mload(add(packed, add(0x20, 56)))
        }
    }

    /// @notice The agent's tradable assets, a bit each (bit `i` for its `i`th asset).
    function tradable(bytes memory packed) internal pure returns (uint256) {
        return _u32(packed, 88);
    }

    /// @notice The most cash one operation spends, whatever its routes buy.
    function maxCashIn(bytes memory packed) internal pure returns (uint256) {
        return _u128(packed, 92);
    }

    function dailyCash(bytes memory packed) internal pure returns (uint256) {
        return _u128(packed, 108);
    }

    /// @notice The agent's lane: its operations' nonce key ends with it (Kernel's key, `‖ lane`), so each agent of an
    /// account sends on a nonce sequence of its own.
    function lane(bytes memory packed) internal pure returns (uint256) {
        return _u16(packed, 124);
    }

    /// @notice The catalog index of the agent's `i`th asset.
    function assetAt(bytes memory packed, uint256 i) internal pure returns (uint256) {
        return _u8(packed, HEADER + i);
    }

    /// @notice The catalog index of the agent's `i`th venue.
    function venueAt(bytes memory packed, uint256 i) internal pure returns (uint256) {
        return _u8(packed, HEADER + assetCount(packed) + i);
    }

    /// @notice Where the first rule set starts.
    function firstRuleSet(bytes memory packed) internal pure returns (uint256) {
        return HEADER + assetCount(packed) + venueCount(packed);
    }

    /// @notice The rule set at `offset`, where its rules start and how long they are, and where the next one starts.
    function ruleSetAt(bytes memory packed, uint256 offset)
        internal
        pure
        returns (address ruleSet, uint256 rulesAt, uint256 rulesLength, uint256 next)
    {
        ruleSet = _address(packed, offset);
        rulesLength = _u16(packed, offset + 20);
        rulesAt = offset + 22;
        next = rulesAt + rulesLength;
    }

    /// @dev One byte per index: `abi.encodePacked` pads each element of an array to a word.
    function _bytes(uint8[] memory indices) private pure returns (bytes memory packed) {
        packed = new bytes(indices.length);
        for (uint256 i; i < indices.length; ++i) {
            packed[i] = bytes1(indices[i]);
        }
    }

    function _checkAscending(uint8[] memory indices) private pure {
        for (uint256 i = 1; i < indices.length; ++i) {
            if (indices[i] <= indices[i - 1]) revert NotAscending();
        }
    }

    // forge-lint: disable-start(unsafe-typecast)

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

    function _u128(bytes memory packed, uint256 offset) private pure returns (uint128) {
        return uint128(_word(packed, offset) >> 128);
    }

    function _address(bytes memory packed, uint256 offset) private pure returns (address) {
        return address(uint160(_word(packed, offset) >> 96));
    }

    // forge-lint: disable-end(unsafe-typecast)
}
