// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {IERC165} from "../../interfaces/IERC165.sol";
import {IFeeSchedule} from "../../interfaces/IFeeSchedule.sol";
import {IPriceSource} from "../../interfaces/IPriceSource.sol";
import {IVenue} from "../../interfaces/IVenue.sol";

/// @notice A catalog: what one chain offers agents, published once and never changed. Its chain, its cash token, the sequencer
/// feed its prices depend on, its fee schedule (or none), its assets (each token with its decimals, its price and its
/// market hours) and its venues (each an adapter, the contract it calls and that adapter's settings). Agents'
/// configurations point at one and pick assets and venues from it by index; listing something new is a new catalog.
/// @dev Stored as the code of a data contract (`ConfigStore`) and read by slices, so a trade copies only the entries
/// it uses, whatever the catalog's size. Layout, in bytes:
/// - 0: `VERSION`; 1–8: the chain id it was published on; 9–10: asset count; 11: venue count; 12–31: cash token; 32:
///   cash decimals; 33–55: cash's price, as an asset's (kind, hours, address, feed decimals; unpriced cash is worth
///   $1); 56–75: sequencer uptime feed (0: none); 76–79: sequencer grace; 80–99: fee schedule (0: none); 100–119: its
///   recipient (`IFeeSchedule.recipient`, read at publish; 0 without a schedule); 120–123: where its settings start;
///   124–125: their length;
/// - `ASSET` bytes per asset: token (20), decimals (1), price kind (1), market hours (1), price address (20), feed
///   decimals (1), flags (1: bit 0 `CASH_LIKE`, the rest reserved and zero);
/// - `VENUE` bytes per venue: adapter (20), target (20), whether it's opaque (1, `IVenue.opaque`, read at publish),
///   where its settings start (4) and their length (2);
/// - the venues' settings, one after another, then the fee schedule's.
library Catalog {
    /// @notice The first byte of every catalog: also tells a catalog from an agent's configuration.
    uint8 internal constant VERSION = 0xC3;

    /// @notice No price: an asset agents may trade only against cash, judged by limits that need none.
    uint8 internal constant UNPRICED = 0;
    /// @notice A Chainlink feed (`latestRoundData`), read by `TradeGuard` itself.
    uint8 internal constant CHAINLINK = 1;
    /// @notice An `IPriceSource`.
    uint8 internal constant SOURCE = 2;

    /// @notice Always open (crypto, a stablecoin).
    uint8 internal constant ALWAYS = 0;
    /// @notice US equities: closed Saturday 00:00 to Monday 00:00 UTC, the weekend in both EST and EDT.
    uint8 internal constant US_EQUITY = 1;

    /// @notice An asset that stands for cash (a vault's share of it, an order's escrow): rule sets may count it as
    /// cash. The guard itself reads no flag.
    uint8 internal constant CASH_LIKE = 1;
    /// @dev The flags with a meaning; any other bit set is refused, so a later meaning can't be read into an old
    /// catalog.
    uint8 internal constant FLAGS = CASH_LIKE;

    uint256 internal constant MAX_ASSETS = 65_535;
    uint256 internal constant MAX_VENUES = 64;
    uint256 internal constant HEADER = 126;
    uint256 internal constant ASSET = 45;
    uint256 internal constant VENUE = 47;

    /// @notice How an asset (or cash) is priced: its kind, its market hours (Chainlink only) and the feed or source.
    struct Price {
        uint8 kind;
        uint8 marketHours;
        address source;
    }

    struct Asset {
        address token;
        Price price;
        uint8 flags;
    }

    struct Venue {
        address adapter;
        address target;
        bytes settings;
    }

    /// @notice The fee schedule agents' operations may pay under, and its settings; a zero schedule (with no settings)
    /// for none.
    struct Fee {
        address schedule;
        bytes settings;
    }

    /// @notice What a publisher hands `Catalogs.publish`, `abi.encode(Init)`; the chain is the one it is published on.
    struct Init {
        uint8 version;
        address cash;
        Price cashPrice;
        address sequencerFeed;
        uint32 sequencerGrace;
        Asset[] assets;
        Venue[] venues;
        Fee fee;
    }

    /// @notice An asset as read back: what `Asset` says, with the token's decimals and its feed's.
    struct Entry {
        address token;
        uint8 decimals;
        uint8 kind;
        uint8 marketHours;
        address source;
        uint8 feedDecimals;
        uint8 flags;
    }

    /// @notice A catalog's header as read back.
    struct Header {
        uint256 chainId;
        uint256 assets;
        uint256 venues;
        Entry cash;
        address sequencerFeed;
        uint256 sequencerGrace;
        address feeSchedule;
        address feeRecipient;
        uint256 feeSettingsAt;
        uint256 feeSettingsLength;
    }

    error UnsupportedVersion(uint8 version);
    error TooManyEntries();
    /// @notice An asset's token is zero, the cash token, or listed twice.
    error InvalidAsset(address token);
    /// @notice An asset sets a flag with no meaning.
    error InvalidFlags(address token);
    /// @notice A venue adapter, price source or fee schedule doesn't say it is one (ERC-165).
    error InvalidPlugin(address plugin);
    /// @notice A price's kind or hours are unknown, its source is missing (or given for an unpriced asset), or a feed's
    /// decimals are over 18.
    error InvalidPrice(address token);
    /// @notice A venue's adapter or target is zero, or a target with the same adapter is listed twice.
    error InvalidVenue(address target);
    /// @notice A token didn't answer `decimals()`, or answered more than 36.
    error InvalidDecimals(address token);
    /// @notice The fee schedule names no recipient for its settings, its settings are too long, or there are settings
    /// without a schedule.
    error InvalidFee(address schedule);

    /// @notice Validates `initData` and packs it. Reads each token's decimals and each feed's, asks each venue's
    /// adapter to check its settings and the fee schedule for its recipient, once, here.
    function pack(bytes calldata initData) internal view returns (bytes memory packed) {
        Init memory init = abi.decode(initData, (Init));
        if (init.version != VERSION) revert UnsupportedVersion(init.version);
        if (init.assets.length > MAX_ASSETS || init.venues.length > MAX_VENUES) revert TooManyEntries();
        if (init.cash == address(0)) revert InvalidAsset(address(0));
        _checkTokens(init.assets, init.cash);

        // A layout, never hashed; every count and width fits (checked above).
        // forge-lint: disable-start(unsafe-typecast, encode-packed-collision)
        bytes memory entries;
        for (uint256 i; i < init.assets.length; ++i) {
            Asset memory listed = init.assets[i];
            if (listed.flags & ~FLAGS != 0) revert InvalidFlags(listed.token);
            entries = abi.encodePacked(
                entries, listed.token, _decimals(listed.token), _price(listed.price, listed.token), listed.flags
            );
        }

        uint256 settingsAt = HEADER + init.assets.length * ASSET + init.venues.length * VENUE;
        bytes memory settings;
        for (uint256 i; i < init.venues.length; ++i) {
            Venue memory listed = init.venues[i];
            _checkVenue(init.venues, i);
            _requireInterface(listed.adapter, type(IVenue).interfaceId);
            IVenue(listed.adapter).validateSettings(listed.target, listed.settings);
            if (listed.settings.length > type(uint16).max) revert InvalidVenue(listed.target);
            entries = abi.encodePacked(
                entries,
                listed.adapter,
                listed.target,
                IVenue(listed.adapter).opaque() ? uint8(1) : uint8(0),
                uint32(settingsAt + settings.length),
                uint16(listed.settings.length)
            );
            settings = abi.encodePacked(settings, listed.settings);
        }

        packed = abi.encodePacked(
            abi.encodePacked(
                VERSION,
                uint64(block.chainid),
                uint16(init.assets.length),
                uint8(init.venues.length),
                init.cash,
                _decimals(init.cash),
                _price(init.cashPrice, init.cash),
                init.sequencerFeed,
                init.sequencerGrace
            ),
            init.fee.schedule,
            _feeRecipient(init.fee),
            uint32(settingsAt + settings.length),
            uint16(init.fee.settings.length),
            entries,
            settings,
            init.fee.settings
        );
        // forge-lint: disable-end(unsafe-typecast, encode-packed-collision)
    }

    // Reading a published catalog: `pack` wrote it, so every offset is in bounds.

    function header(address catalog) internal view returns (Header memory h) {
        bytes memory data = read(catalog, 0, HEADER);
        h.chainId = _u64(data, 1);
        h.assets = _u16(data, 9);
        h.venues = _u8(data, 11);
        h.cash = Entry({
            token: _address(data, 12),
            decimals: _u8(data, 32),
            kind: _u8(data, 33),
            marketHours: _u8(data, 34),
            source: _address(data, 35),
            feedDecimals: _u8(data, 55),
            flags: 0
        });
        h.sequencerFeed = _address(data, 56);
        h.sequencerGrace = _u32(data, 76);
        h.feeSchedule = _address(data, 80);
        h.feeRecipient = _address(data, 100);
        h.feeSettingsAt = _u32(data, 120);
        h.feeSettingsLength = _u16(data, 124);
    }

    /// @notice The `index`th asset.
    function asset(address catalog, uint256 index) internal view returns (Entry memory) {
        return entryAt(read(catalog, HEADER + index * ASSET, ASSET), 0);
    }

    /// @notice The asset entries from the `first`th to the `last`th, copied in one read: `entryAt` reads each, at
    /// `(index - first) * ASSET`.
    function assets(address catalog, uint256 first, uint256 last) internal view returns (bytes memory) {
        return read(catalog, HEADER + first * ASSET, (last - first + 1) * ASSET);
    }

    /// @notice The token of the asset entry at `offset` of `data`.
    function tokenAt(bytes memory data, uint256 offset) internal pure returns (address) {
        return _address(data, offset);
    }

    /// @notice The decimals of the asset entry at `offset` of `data`.
    function decimalsAt(bytes memory data, uint256 offset) internal pure returns (uint8) {
        return _u8(data, offset + 20);
    }

    /// @notice The price kind of the asset entry at `offset` of `data`.
    function kindAt(bytes memory data, uint256 offset) internal pure returns (uint8) {
        return _u8(data, offset + 21);
    }

    /// @notice The flags of the asset entry at `offset` of `data`.
    function flagsAt(bytes memory data, uint256 offset) internal pure returns (uint8) {
        return _u8(data, offset + 44);
    }

    /// @notice The price source (or feed) of the asset entry at `offset` of `data`.
    function sourceAt(bytes memory data, uint256 offset) internal pure returns (address) {
        return _address(data, offset + 23);
    }

    /// @notice The asset entry at `offset` of `data`.
    function entryAt(bytes memory data, uint256 offset) internal pure returns (Entry memory) {
        return Entry({
            token: _address(data, offset),
            decimals: _u8(data, offset + 20),
            kind: _u8(data, offset + 21),
            marketHours: _u8(data, offset + 22),
            source: _address(data, offset + 23),
            feedDecimals: _u8(data, offset + 43),
            flags: _u8(data, offset + 44)
        });
    }

    /// @notice The `index`th venue: its adapter, its target, whether it's opaque, and where its settings are, given
    /// the catalog's asset count.
    function venue(address catalog, uint256 catalogAssets, uint256 index)
        internal
        view
        returns (address adapter, address target, bool opaque, uint256 settingsAt, uint256 settingsLength)
    {
        return venueAt(venues(catalog, catalogAssets, index, index), 0);
    }

    /// @notice The venue entries from the `first`th to the `last`th, given the catalog's asset count, copied in one
    /// read: `venueAt` and `targetAt` read each, at `(index - first) * VENUE`.
    function venues(address catalog, uint256 catalogAssets, uint256 first, uint256 last)
        internal
        view
        returns (bytes memory)
    {
        return read(catalog, HEADER + catalogAssets * ASSET + first * VENUE, (last - first + 1) * VENUE);
    }

    /// @notice The target of the venue entry at `offset` of `data`.
    function targetAt(bytes memory data, uint256 offset) internal pure returns (address) {
        return _address(data, offset + 20);
    }

    /// @notice The venue entry at `offset` of `data`: its adapter, its target, whether it's opaque, and where its
    /// settings are.
    function venueAt(bytes memory data, uint256 offset)
        internal
        pure
        returns (address adapter, address target, bool opaque, uint256 settingsAt, uint256 settingsLength)
    {
        return (
            _address(data, offset),
            _address(data, offset + 20),
            _u8(data, offset + 40) == 1,
            _u32(data, offset + 41),
            _u16(data, offset + 45)
        );
    }

    /// @notice `length` bytes of the catalog from `start`: the data after SSTORE2's leading `STOP` byte.
    function read(address catalog, uint256 start, uint256 length) internal view returns (bytes memory data) {
        assembly ("memory-safe") {
            data := mload(0x40)
            mstore(data, length)
            extcodecopy(catalog, add(data, 0x20), add(start, 1), length)
            mstore(0x40, and(add(add(data, 0x3f), length), not(0x1f)))
        }
    }

    function _checkTokens(Asset[] memory listed, address cashToken) private pure {
        for (uint256 i; i < listed.length; ++i) {
            address token = listed[i].token;
            if (token == address(0) || token == cashToken) revert InvalidAsset(token);
            for (uint256 j; j < i; ++j) {
                if (listed[j].token == token) revert InvalidAsset(token);
            }
        }
    }

    function _checkVenue(Venue[] memory all, uint256 i) private pure {
        Venue memory listed = all[i];
        if (listed.adapter == address(0) || listed.target == address(0)) revert InvalidVenue(listed.target);
        for (uint256 j; j < i; ++j) {
            if (all[j].target == listed.target && all[j].adapter == listed.adapter) {
                revert InvalidVenue(listed.target);
            }
        }
    }

    /// @dev The fee schedule's recipient for its settings, or 0 without a schedule (and then no settings).
    function _feeRecipient(Fee memory fee) private view returns (address to) {
        if (fee.schedule == address(0)) {
            if (fee.settings.length != 0) revert InvalidFee(address(0));
            return address(0);
        }
        if (fee.settings.length > type(uint16).max) revert InvalidFee(fee.schedule);
        _requireInterface(fee.schedule, type(IFeeSchedule).interfaceId);
        to = IFeeSchedule(fee.schedule).recipient(fee.settings);
        if (to == address(0)) revert InvalidFee(fee.schedule);
    }

    /// @dev A price's packed bytes: kind (1), hours (1), source (20), feed decimals (1).
    function _price(Price memory price, address token) private view returns (bytes memory) {
        if (price.kind > SOURCE || price.marketHours > US_EQUITY) revert InvalidPrice(token);
        if ((price.kind == UNPRICED) != (price.source == address(0))) revert InvalidPrice(token);
        uint8 feedDecimals = 0;
        if (price.kind == SOURCE) _requireInterface(price.source, type(IPriceSource).interfaceId);
        if (price.kind == CHAINLINK) {
            feedDecimals = _decimals(price.source);
            if (feedDecimals > 18) revert InvalidPrice(token);
        }
        return abi.encodePacked(price.kind, price.marketHours, price.source, feedDecimals);
    }

    /// @dev `plugin` answers ERC-165 for `interfaceId`, read as a bare `staticcall` so a contract without the function
    /// (or no contract) is refused rather than reverting without a reason.
    function _requireInterface(address plugin, bytes4 interfaceId) private view {
        (bool ok, bytes memory result) = plugin.staticcall(abi.encodeCall(IERC165.supportsInterface, (interfaceId)));
        if (!ok || result.length < 32 || abi.decode(result, (uint256)) != 1) revert InvalidPlugin(plugin);
    }

    function _decimals(address token) private view returns (uint8 value) {
        (bool ok, bytes memory result) = token.staticcall(abi.encodeWithSignature("decimals()"));
        if (!ok || result.length < 32) revert InvalidDecimals(token);
        uint256 decimals = abi.decode(result, (uint256));
        if (decimals > 36) revert InvalidDecimals(token);
        // At most 36 (checked above).
        // forge-lint: disable-next-line(unsafe-typecast)
        return uint8(decimals);
    }

    // forge-lint: disable-start(unsafe-typecast)

    function _word(bytes memory data, uint256 offset) private pure returns (uint256 value) {
        assembly ("memory-safe") {
            value := mload(add(add(data, 0x20), offset))
        }
    }

    function _u8(bytes memory data, uint256 offset) private pure returns (uint8) {
        return uint8(_word(data, offset) >> 248);
    }

    function _u16(bytes memory data, uint256 offset) private pure returns (uint16) {
        return uint16(_word(data, offset) >> 240);
    }

    function _u32(bytes memory data, uint256 offset) private pure returns (uint32) {
        return uint32(_word(data, offset) >> 224);
    }

    function _u64(bytes memory data, uint256 offset) private pure returns (uint64) {
        return uint64(_word(data, offset) >> 192);
    }

    function _address(bytes memory data, uint256 offset) private pure returns (address) {
        return address(uint160(_word(data, offset) >> 96));
    }

    // forge-lint: disable-end(unsafe-typecast)
}
