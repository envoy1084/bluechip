// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

/// @notice An agent's trading configuration for `TradePolicy`: what the owner signs when locking the agent, packed into
/// one versioned byte string the policy reads back during validation.
/// @dev Layout, in 32-byte words:
/// - word 0: version (bits 0–7), mode (8–15), most pairs per operation (16–23), how many stock, pool and venue words
///   follow (24–31, 32–39, 40–47), the most USDC per stock per operation (48–151), the daily budget (152–255);
/// - word 1: the agent (`agentKey`), the same in every session of one agent;
/// - one word per stock the agent trades;
/// - pool words, two pools each: the high 128 bits of `keccak256(abi.encode(token0, token1, tickSpacing))`;
/// - venue words: target (bits 0–159), kind (160–167), shapes (168–175); a 0x venue is followed by its Settler's word.
/// Pure, so every rule of the layout is tested without a chain.
library TradeConfig {
    /// @notice The only layout this version reads.
    uint8 internal constant VERSION = 1;

    uint8 internal constant BUY = 0;
    uint8 internal constant SELL = 1;
    uint8 internal constant BOTH = 2;
    uint8 internal constant REBALANCE = 3;

    /// @notice Aerodrome Slipstream's router: `exactInputSingle` and `exactInput`.
    uint8 internal constant SLIPSTREAM = 0;
    /// @notice KyberSwap's `MetaAggregationRouterV2`: `swap`.
    uint8 internal constant KYBER = 1;
    /// @notice 0x's `AllowanceHolder`: `exec`, handing the tokens to its Settler.
    uint8 internal constant ZEROX = 2;

    /// @notice A Slipstream venue's shape bits: one pool, and a path of pools.
    uint8 internal constant SINGLE = 1;
    uint8 internal constant PATH = 2;

    uint256 internal constant MAX_STOCKS = 32;
    uint256 internal constant MAX_POOLS = 64;
    uint256 internal constant MAX_VENUES = 8;
    uint256 internal constant MAX_PAIRS = 8;
    /// @dev Each USDC limit fits in 104 bits (about 2 × 10^25 dollars).
    uint256 internal constant LIMIT_BITS = 104;

    uint256 private constant HEAD_WORDS = 2;
    uint256 private constant BYTE = 0xff;

    /// @notice The agent's direction and limits.
    struct Settings {
        uint8 mode;
        uint8 maxPairs;
        uint128 maxUsdcIn;
        uint128 dailyBudget;
    }

    /// @notice A Slipstream pool the agent may swap in: its two tokens, in either order, and its tick spacing.
    struct Pool {
        address tokenA;
        address tokenB;
        int24 tickSpacing;
    }

    /// @notice A venue the agent may trade through: its kind, the Slipstream shapes allowed, the contract it calls
    /// (and approves), and for 0x the Settler `AllowanceHolder` hands the tokens to.
    struct Venue {
        uint8 kind;
        uint8 shapes;
        address target;
        address settler;
    }

    /// @notice What the owner signs, `abi.encode(Init)`: the encoding's version (`VERSION`), then the configuration.
    struct Init {
        uint8 version;
        Settings settings;
        bytes32 agent;
        address[] stocks;
        Pool[] pools;
        Venue[] venues;
    }

    /// @notice The configuration's version isn't one this policy reads.
    error UnsupportedVersion(uint8 version);
    /// @notice The mode isn't buy, sell, both or rebalance.
    error InvalidMode(uint8 mode);
    /// @notice The most pairs per operation is 0 or above `MAX_PAIRS`.
    error InvalidMaxPairs(uint8 maxPairs);
    /// @notice A USDC limit doesn't fit in `LIMIT_BITS`.
    error LimitTooLarge();
    /// @notice More stocks, pools or venues than the policy reads.
    error TooManyEntries();
    /// @notice A stock is the zero address, USDC itself, or listed twice.
    error InvalidStock(address stock);
    /// @notice A pool's tokens are equal or zero, or the pool is listed twice.
    error InvalidPool(address tokenA, address tokenB, int24 tickSpacing);
    /// @notice A venue's kind, shapes, target or Settler don't fit together, or its target is listed twice.
    error InvalidVenue(address target);

    /// @notice Validates `initData` and packs it, version first.
    function pack(bytes calldata initData, address usdc) internal pure returns (bytes memory packed) {
        Init memory init = abi.decode(initData, (Init));
        if (init.version != VERSION) revert UnsupportedVersion(init.version);
        _checkSettings(init.settings);
        _checkStocks(init.stocks, usdc);
        _checkPools(init.pools);
        uint256 venueWords = _checkVenues(init.venues);
        uint256 poolWords = (init.pools.length + 1) / 2;

        packed = new bytes(32 * (HEAD_WORDS + init.stocks.length + poolWords + venueWords));
        _set(
            packed,
            0,
            uint256(VERSION) | uint256(init.settings.mode) << 8 | uint256(init.settings.maxPairs) << 16
                | init.stocks.length << 24 | poolWords << 32 | venueWords << 40 | uint256(init.settings.maxUsdcIn) << 48
                | uint256(init.settings.dailyBudget) << (48 + LIMIT_BITS)
        );
        _set(packed, 1, uint256(init.agent));

        uint256 position = HEAD_WORDS;
        for (uint256 i; i < init.stocks.length; ++i) {
            _set(packed, position++, uint160(init.stocks[i]));
        }
        for (uint256 i = 0; i < init.pools.length; i += 2) {
            uint256 low = poolKey(init.pools[i].tokenA, init.pools[i].tokenB, init.pools[i].tickSpacing);
            uint256 high = i + 1 < init.pools.length
                ? poolKey(init.pools[i + 1].tokenA, init.pools[i + 1].tokenB, init.pools[i + 1].tickSpacing)
                : 0;
            _set(packed, position++, low | high << 128);
        }
        for (uint256 i; i < init.venues.length; ++i) {
            Venue memory listed = init.venues[i];
            _set(
                packed, position++, uint160(listed.target) | uint256(listed.kind) << 160 | uint256(listed.shapes) << 168
            );
            if (listed.kind == ZEROX) _set(packed, position++, uint160(listed.settler));
        }
    }

    /// @notice A pool's key: the high 128 bits of its sorted tokens and tick spacing, hashed. Never 0 for a real pool,
    /// so 0 marks an empty half of a pool word.
    function poolKey(address tokenA, address tokenB, int24 tickSpacing) internal pure returns (uint128) {
        (address token0, address token1) = tokenA < tokenB ? (tokenA, tokenB) : (tokenB, tokenA);
        return uint128(uint256(keccak256(abi.encode(token0, token1, tickSpacing))) >> 128);
    }

    // Reading a packed configuration. Each reader takes what `pack` wrote, so it never sees a malformed one, and each
    // field is cut back to the width `pack` gave it.
    // forge-lint: disable-start(unsafe-typecast)

    function version(bytes memory packed) internal pure returns (uint8) {
        return uint8(_word(packed, 0));
    }

    function mode(bytes memory packed) internal pure returns (uint8) {
        return uint8(_word(packed, 0) >> 8);
    }

    function maxPairs(bytes memory packed) internal pure returns (uint256) {
        return (_word(packed, 0) >> 16) & BYTE;
    }

    function maxUsdcIn(bytes memory packed) internal pure returns (uint256) {
        return (_word(packed, 0) >> 48) & ((1 << LIMIT_BITS) - 1);
    }

    function dailyBudget(bytes memory packed) internal pure returns (uint256) {
        return _word(packed, 0) >> (48 + LIMIT_BITS);
    }

    function agent(bytes memory packed) internal pure returns (bytes32) {
        return bytes32(_word(packed, 1));
    }

    function stockCount(bytes memory packed) internal pure returns (uint256) {
        return (_word(packed, 0) >> 24) & BYTE;
    }

    /// @notice Whether `token` is one of the agent's stocks, and its position among them.
    function stockIndex(bytes memory packed, address token) internal pure returns (bool found, uint256 index) {
        uint256 count = stockCount(packed);
        for (uint256 i; i < count; ++i) {
            if (address(uint160(_word(packed, HEAD_WORDS + i))) == token) return (true, i);
        }
    }

    /// @notice Whether the pool of `tokenA`, `tokenB` and `tickSpacing` is one the agent may swap in.
    function hasPool(bytes memory packed, address tokenA, address tokenB, int24 tickSpacing)
        internal
        pure
        returns (bool)
    {
        uint256 key = poolKey(tokenA, tokenB, tickSpacing);
        uint256 head = _word(packed, 0);
        uint256 start = HEAD_WORDS + ((head >> 24) & BYTE);
        uint256 end = start + ((head >> 32) & BYTE);
        for (uint256 i = start; i < end; ++i) {
            uint256 word = _word(packed, i);
            if (uint128(word) == key || word >> 128 == key) return true;
        }
        return false;
    }

    /// @notice The venue whose target is `target`: whether there is one, its kind, its shapes, and its Settler (0x).
    function venue(bytes memory packed, address target)
        internal
        pure
        returns (bool found, uint8 kind, uint8 shapes, address settler)
    {
        uint256 head = _word(packed, 0);
        uint256 position = HEAD_WORDS + ((head >> 24) & BYTE) + ((head >> 32) & BYTE);
        uint256 end = position + ((head >> 40) & BYTE);
        while (position < end) {
            uint256 word = _word(packed, position++);
            kind = uint8(word >> 160);
            if (kind == ZEROX) settler = address(uint160(_word(packed, position++)));
            if (address(uint160(word)) == target) return (true, kind, uint8(word >> 168), settler);
        }
        return (false, 0, 0, address(0));
    }

    // forge-lint: disable-end(unsafe-typecast)

    function _checkSettings(Settings memory settings) private pure {
        if (settings.mode > REBALANCE) revert InvalidMode(settings.mode);
        if (settings.maxPairs == 0 || settings.maxPairs > MAX_PAIRS) revert InvalidMaxPairs(settings.maxPairs);
        if (settings.maxUsdcIn >> LIMIT_BITS != 0 || settings.dailyBudget >> LIMIT_BITS != 0) revert LimitTooLarge();
    }

    function _checkStocks(address[] memory stocks, address usdc) private pure {
        if (stocks.length > MAX_STOCKS) revert TooManyEntries();
        for (uint256 i; i < stocks.length; ++i) {
            if (stocks[i] == address(0) || stocks[i] == usdc) revert InvalidStock(stocks[i]);
            for (uint256 j; j < i; ++j) {
                if (stocks[j] == stocks[i]) revert InvalidStock(stocks[i]);
            }
        }
    }

    function _checkPools(Pool[] memory pools) private pure {
        if (pools.length > MAX_POOLS) revert TooManyEntries();
        for (uint256 i; i < pools.length; ++i) {
            Pool memory pool = pools[i];
            if (pool.tokenA == pool.tokenB || pool.tokenA == address(0) || pool.tokenB == address(0)) {
                revert InvalidPool(pool.tokenA, pool.tokenB, pool.tickSpacing);
            }
            uint128 key = poolKey(pool.tokenA, pool.tokenB, pool.tickSpacing);
            for (uint256 j; j < i; ++j) {
                if (poolKey(pools[j].tokenA, pools[j].tokenB, pools[j].tickSpacing) == key) {
                    revert InvalidPool(pool.tokenA, pool.tokenB, pool.tickSpacing);
                }
            }
        }
    }

    /// @dev Returns how many words the venues take: one each, and one more for a 0x venue's Settler.
    function _checkVenues(Venue[] memory venues) private pure returns (uint256 words) {
        if (venues.length > MAX_VENUES) revert TooManyEntries();
        for (uint256 i; i < venues.length; ++i) {
            Venue memory listed = venues[i];
            bool shapesFit = listed.kind == SLIPSTREAM
                ? listed.shapes != 0 && listed.shapes & ~(SINGLE | PATH) == 0
                : listed.shapes == 0;
            bool settlerFits = (listed.kind == ZEROX) == (listed.settler != address(0));
            if (listed.kind > ZEROX || !shapesFit || !settlerFits || listed.target == address(0)) {
                revert InvalidVenue(listed.target);
            }
            for (uint256 j; j < i; ++j) {
                if (venues[j].target == listed.target) revert InvalidVenue(listed.target);
            }
            words += listed.kind == ZEROX ? 2 : 1;
        }
    }

    function _word(bytes memory packed, uint256 index) private pure returns (uint256 word) {
        assembly ("memory-safe") {
            word := mload(add(add(packed, 0x20), shl(5, index)))
        }
    }

    function _set(bytes memory packed, uint256 index, uint256 word) private pure {
        assembly ("memory-safe") {
            mstore(add(add(packed, 0x20), shl(5, index)), word)
        }
    }
}
