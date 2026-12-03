// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {Catalog} from "../../../src/core/libraries/Catalog.sol";
import {Prices} from "../../../src/core/libraries/Prices.sol";
import {IPricing} from "../../../src/interfaces/IPricing.sol";
import {GuardTest} from "../../utils/GuardTest.sol";
import {TestFeed} from "../../utils/StandIns.sol";

/// @notice `Pricing`: cash's price and the asked entries' quotes from the catalog, after the sequencer. How each feed
/// or source is read is `PricesTest`'s.
contract PricingTest is GuardTest {
    function test_eachEntryIsQuotedInTheOrderAsked() public view {
        uint256[] memory entries = new uint256[](4);
        (entries[0], entries[1], entries[2], entries[3]) = (SOURCED, STOCK1, UNPRICED, STOCK0);

        (IPricing.Quote memory cash, IPricing.Quote[] memory quotes) = pricing.quote(catalog, entries, NOW);

        IPricing.Quote[] memory expected = new IPricing.Quote[](4);
        expected[0] = IPricing.Quote(25e18, NOW, true);
        expected[1] = IPricing.Quote(200e18, NOW, true);
        expected[2] = IPricing.Quote(1e18, NOW, true);
        expected[3] = IPricing.Quote(100e18, NOW, true);
        assertEq(abi.encode(cash), abi.encode(IPricing.Quote(1e18, NOW, true)), "unpriced cash is a dollar, now");
        assertEq(abi.encode(quotes), abi.encode(expected));
    }

    function test_withNoEntriesOnlyCashIsPriced() public view {
        (IPricing.Quote memory cash, IPricing.Quote[] memory quotes) = pricing.quote(catalog, new uint256[](0), NOW);

        assertEq(cash.price, 1e18);
        assertEq(quotes.length, 0);
    }

    function test_aSequencerDownRefusesEvenWithNoEntries() public {
        sequencer.set(1, NOW - 2 hours, NOW - 2 hours);

        vm.expectRevert(Prices.SequencerDown.selector);
        pricing.quote(catalog, new uint256[](0), NOW);
    }

    function test_anEntryWithNoPriceIsRefused() public {
        feeds[1].set(0, NOW, NOW);
        uint256[] memory entries = new uint256[](1);
        entries[0] = STOCK1;

        vm.expectRevert(abi.encodeWithSelector(Prices.PriceUnavailable.selector, address(stocks[1])));
        pricing.quote(catalog, entries, NOW);
    }

    /// @dev How old a price may be is the outcome's to judge (`Value`): the quote carries when it was set.
    function test_cashPricedByAFeedIsQuotedWithItsTimeAndMarket() public {
        TestFeed cashFeed = new TestFeed();
        cashFeed.set(0.999e8, NOW - 81 hours, NOW - 81 hours);
        Catalog.Init memory init = catalogInit();
        init.cashPrice = Catalog.Price(Catalog.CHAINLINK, Catalog.ALWAYS, address(cashFeed));
        address pricedCash = catalogs.publish(abi.encode(init));

        (IPricing.Quote memory cash,) = pricing.quote(pricedCash, new uint256[](0), NOW);

        assertEq(abi.encode(cash), abi.encode(IPricing.Quote(0.999e18, NOW - 81 hours, true)));
    }
}
