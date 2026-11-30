// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {Catalog} from "./Catalog.sol";
import {TokenReads} from "./TokenReads.sol";

/// @notice Reads a catalog entry's price: a Chainlink feed directly (no adapter between), or its `IPriceSource`.
/// Prices come back as USD × 1e18 per whole token.
library Prices {
    /// @notice An asset's feed or source has no positive price: nothing trades or is valued on it.
    error PriceUnavailable(address token);
    /// @notice The chain's sequencer is down, or came back less than the grace period ago: prices can't be trusted.
    error SequencerDown();

    /// @dev `price(address)` and `latestRoundData()`.
    bytes4 private constant PRICE = 0xaea91078;

    /// @notice `entry`'s price at `time`, when it was set, and whether its market is open. Unpriced cash is $1, set now.
    function read(Catalog.Entry memory entry, uint256 time)
        internal
        view
        returns (uint256 usd, uint256 updatedAt, bool open)
    {
        if (entry.kind == Catalog.CHAINLINK) {
            int256 answer;
            (answer,, updatedAt) = TokenReads.latestRound(entry.source);
            if (answer <= 0) revert PriceUnavailable(entry.token);
            // Positive (checked above); a feed's decimals are at most 18 (checked at publish).
            // forge-lint: disable-next-line(unsafe-typecast)
            usd = uint256(answer) * 10 ** (18 - entry.feedDecimals);
            open = entry.marketHours == Catalog.ALWAYS || !weekend(time);
        } else if (entry.kind == Catalog.SOURCE) {
            (usd, updatedAt, open) = _source(entry.source, entry.token);
            if (usd == 0) revert PriceUnavailable(entry.token);
        } else {
            return (1e18, time, true);
        }
    }

    /// @notice Whether `time` falls in the US market's weekend, Saturday 00:00 to Monday 00:00 UTC: the hours it is
    /// closed in both EST and EDT. Holidays aren't known onchain; a price older than the live age counts as paused.
    function weekend(uint256 time) internal pure returns (bool) {
        // 1 January 1970 was a Thursday: day 0 is weekday 4, counting from Sunday as 0.
        uint256 weekday = (time / 1 days + 4) % 7;
        return weekday == 0 || weekday == 6;
    }

    /// @notice Reverts unless the sequencer has been up for longer than `grace` (none on a chain without a `feed`).
    function checkSequencer(address feed, uint256 grace, uint256 time) internal view {
        if (feed == address(0)) return;
        (int256 answer, uint256 startedAt,) = TokenReads.latestRound(feed);
        // A `startedAt` of 0 is a round the feed never filled: nothing says how long the sequencer has been up.
        if (answer != 0 || startedAt == 0 || startedAt > time || time - startedAt <= grace) revert SequencerDown();
    }

    /// @dev `IPriceSource.price(token)` as a bare `staticcall` with a fixed return size.
    function _source(address source, address token) private view returns (uint256 usd, uint256 updatedAt, bool open) {
        bool ok;
        uint256 openWord;
        assembly ("memory-safe") {
            let input := mload(0x40)
            mstore(input, PRICE)
            mstore(add(input, 0x04), token)
            ok := staticcall(gas(), source, input, 0x24, input, 0x60)
            ok := and(ok, gt(returndatasize(), 0x5f))
            usd := mload(input)
            updatedAt := mload(add(input, 0x20))
            openWord := mload(add(input, 0x40))
        }
        if (!ok || openWord > 1) revert TokenReads.ReadFailed(source);
        open = openWord == 1;
    }
}
