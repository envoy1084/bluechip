// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {Test} from "forge-std/Test.sol";

import {Catalog} from "../../../src/core/libraries/Catalog.sol";
import {Prices} from "../../../src/core/libraries/Prices.sol";
import {TokenReads} from "../../../src/core/libraries/TokenReads.sol";
import {PricesHarness} from "../../utils/Harnesses.sol";
import {TestFeed, TestPriceSource} from "../../utils/StandIns.sol";

/// @notice Reading a catalog entry's price: Chainlink's answer scaled to 1e18 by the feed's decimals and judged against
/// market hours, a source's quote, unpriced cash at $1, and the sequencer's uptime.
contract PricesTest is Test {
    /// @dev Monday 2026-11-30 13:20 UTC; Saturday 2026-12-05 and Sunday 2026-12-06 at noon.
    uint256 internal constant MONDAY = 1_796_040_000;
    uint256 internal constant SATURDAY = 1_796_472_000;
    uint256 internal constant SUNDAY = 1_796_558_400;
    address internal constant TOKEN = address(0x70ce);

    PricesHarness internal prices = new PricesHarness();
    TestFeed internal feed = new TestFeed();
    TestPriceSource internal source = new TestPriceSource();

    function test_aChainlinkAnswerIsScaledByItsFeedsDecimals() public {
        feed.set(123.45e8, MONDAY, MONDAY - 60);
        (uint256 usd, uint256 updatedAt, bool open) = prices.read(chainlink(8, Catalog.US_EQUITY), MONDAY);
        assertEq(abi.encode(usd, updatedAt, open), abi.encode(uint256(123.45e18), MONDAY - 60, true));

        feed.set(123.45e6, MONDAY, MONDAY);
        (usd,,) = prices.read(chainlink(6, Catalog.US_EQUITY), MONDAY);
        assertEq(usd, 123.45e18, "6 decimals");

        feed.set(123.45e18, MONDAY, MONDAY);
        (usd,,) = prices.read(chainlink(18, Catalog.US_EQUITY), MONDAY);
        assertEq(usd, 123.45e18, "18 decimals");
    }

    function test_aChainlinkAnswerOfZeroIsNoPrice() public {
        feed.set(0, MONDAY, MONDAY);
        vm.expectRevert(abi.encodeWithSelector(Prices.PriceUnavailable.selector, TOKEN));
        prices.read(chainlink(8, Catalog.US_EQUITY), MONDAY);
    }

    function test_aNegativeChainlinkAnswerIsNoPrice() public {
        feed.set(-1, MONDAY, MONDAY);
        vm.expectRevert(abi.encodeWithSelector(Prices.PriceUnavailable.selector, TOKEN));
        prices.read(chainlink(8, Catalog.US_EQUITY), MONDAY);
    }

    function test_aFeedThatCantBeReadIsRefused() public {
        feed.setUnreadable(true);
        vm.expectRevert(abi.encodeWithSelector(TokenReads.ReadFailed.selector, address(feed)));
        prices.read(chainlink(8, Catalog.US_EQUITY), MONDAY);
    }

    function test_aUsEquitysMarketIsClosedAtTheWeekendOnly() public {
        feed.set(100e8, MONDAY, MONDAY);
        (,, bool saturday) = prices.read(chainlink(8, Catalog.US_EQUITY), SATURDAY);
        (,, bool sunday) = prices.read(chainlink(8, Catalog.US_EQUITY), SUNDAY);
        (,, bool monday) = prices.read(chainlink(8, Catalog.US_EQUITY), MONDAY);
        (,, bool always) = prices.read(chainlink(8, Catalog.ALWAYS), SATURDAY);

        assertEq(abi.encode(saturday, sunday, monday, always), abi.encode(false, false, true, true));
    }

    function test_theWeekendRunsFromSaturdayToMondayUtc() public pure {
        uint256 saturdayStart = SATURDAY - 12 hours;
        assertFalse(Prices.weekend(saturdayStart - 1), "Friday's last second");
        assertTrue(Prices.weekend(saturdayStart), "Saturday 00:00");
        assertTrue(Prices.weekend(saturdayStart + 2 days - 1), "Sunday's last second");
        assertFalse(Prices.weekend(saturdayStart + 2 days), "Monday 00:00");
    }

    function test_aSourcesQuoteIsReadAsItIs() public {
        source.set(TOKEN, 25e18, MONDAY - 5, false);
        (uint256 usd, uint256 updatedAt, bool open) = prices.read(sourced(), MONDAY);
        assertEq(abi.encode(usd, updatedAt, open), abi.encode(uint256(25e18), MONDAY - 5, false));
    }

    function test_aSourceWithNoPriceIsRefused() public {
        vm.expectRevert(abi.encodeWithSelector(Prices.PriceUnavailable.selector, TOKEN));
        prices.read(sourced(), MONDAY);
    }

    function test_aSourceThatCantBeReadIsRefused() public {
        source.setUnreadable(true);
        vm.expectRevert(abi.encodeWithSelector(TokenReads.ReadFailed.selector, address(source)));
        prices.read(sourced(), MONDAY);
    }

    function test_unpricedCashIsOneDollarNow() public view {
        Catalog.Entry memory cash = Catalog.Entry(TOKEN, 6, Catalog.UNPRICED, Catalog.ALWAYS, address(0), 0, 0);
        (uint256 usd, uint256 updatedAt, bool open) = prices.read(cash, MONDAY);
        assertEq(abi.encode(usd, updatedAt, open), abi.encode(uint256(1e18), MONDAY, true));
    }

    function test_noSequencerFeedChecksNothing() public view {
        prices.checkSequencer(address(0), 1 hours, MONDAY);
    }

    function test_aSequencerUpPastTheGracePasses() public {
        feed.set(0, MONDAY - 1 hours - 1, MONDAY);
        prices.checkSequencer(address(feed), 1 hours, MONDAY);
    }

    function test_aSequencerDownIsRefused() public {
        feed.set(1, MONDAY - 2 hours, MONDAY);
        vm.expectRevert(Prices.SequencerDown.selector);
        prices.checkSequencer(address(feed), 1 hours, MONDAY);
    }

    function test_aSequencerBackWithinTheGraceIsRefused() public {
        feed.set(0, MONDAY - 1 hours, MONDAY);
        vm.expectRevert(Prices.SequencerDown.selector);
        prices.checkSequencer(address(feed), 1 hours, MONDAY);
    }

    function test_aSequencerRoundNeverFilledIsRefused() public {
        feed.set(0, 0, 0);
        vm.expectRevert(Prices.SequencerDown.selector);
        prices.checkSequencer(address(feed), 1 hours, MONDAY);
    }

    function test_aSequencerUpSinceAfterNowIsRefused() public {
        feed.set(0, MONDAY + 1, MONDAY);
        vm.expectRevert(Prices.SequencerDown.selector);
        prices.checkSequencer(address(feed), 1 hours, MONDAY);
    }

    function chainlink(uint8 feedDecimals, uint8 marketHours) internal view returns (Catalog.Entry memory) {
        return Catalog.Entry(TOKEN, 8, Catalog.CHAINLINK, marketHours, address(feed), feedDecimals, 0);
    }

    function sourced() internal view returns (Catalog.Entry memory) {
        return Catalog.Entry(TOKEN, 18, Catalog.SOURCE, Catalog.ALWAYS, address(source), 0, 0);
    }
}
