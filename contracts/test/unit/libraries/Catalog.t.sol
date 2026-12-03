// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {Vm} from "forge-std/Vm.sol";

import {Catalog} from "../../../src/core/libraries/Catalog.sol";
import {BpsFee} from "../../../src/fees/BpsFee.sol";
import {IVenue} from "../../../src/interfaces/IVenue.sol";
import {GuardTest} from "../../utils/GuardTest.sol";
import {CatalogHarness} from "../../utils/Harnesses.sol";
import {TestFeeSchedule, TestFeed, TestToken} from "../../utils/StandIns.sol";

/// @notice Publishing a catalog through `Catalogs.publish`: what it reads back, and what it refuses.
contract CatalogTest is GuardTest {
    CatalogHarness internal reader = new CatalogHarness();

    function test_aPublishedCatalogReadsBackItsHeader() public view {
        Catalog.Header memory header = reader.header(catalog);

        assertEq(header.chainId, block.chainid, "the chain it was published on");
        assertEq(header.assets, 5, "assets");
        assertEq(header.venues, 3, "venues");
        assertEq(header.cash.token, address(usdc), "cash");
        assertEq(header.cash.decimals, 6, "cash decimals");
        assertEq(header.cash.kind, Catalog.UNPRICED, "cash at $1");
        assertEq(header.sequencerFeed, address(sequencer), "sequencer feed");
        assertEq(header.sequencerGrace, 1 hours, "sequencer grace");
        assertEq(header.feeSchedule, address(fees), "fee schedule");
        assertEq(header.feeRecipient, treasury, "its recipient, read at publish");
    }

    function test_theFeeSchedulesSettingsReadBack() public view {
        assertEq(reader.feeSettings(catalog), abi.encode(treasury, FEE_BPS));
    }

    function test_aCatalogWithoutAFeeScheduleReadsBackNone() public {
        Catalog.Init memory init = catalogInit();
        init.fee = Catalog.Fee(address(0), "");

        Catalog.Header memory header = reader.header(catalogs.publish(abi.encode(init)));

        assertEq(abi.encode(header.feeSchedule, header.feeRecipient, header.feeSettingsLength), abi.encode(0, 0, 0));
    }

    function test_eachAssetReadsBackWithItsTokensAndFeedsDecimals() public view {
        Catalog.Entry memory stock = reader.asset(catalog, STOCK1);
        assertEq(
            abi.encode(stock),
            abi.encode(
                Catalog.Entry(address(stocks[1]), 8, Catalog.CHAINLINK, Catalog.US_EQUITY, address(feeds[1]), 8, 0)
            ),
            "a stock on its feed"
        );
        assertEq(
            abi.encode(reader.asset(catalog, SOURCED)),
            abi.encode(Catalog.Entry(address(sourced), 18, Catalog.SOURCE, Catalog.ALWAYS, address(source), 0, 0)),
            "an asset on a price source"
        );
        assertEq(
            abi.encode(reader.asset(catalog, UNPRICED)),
            abi.encode(Catalog.Entry(address(unpriced), 8, Catalog.UNPRICED, Catalog.ALWAYS, address(0), 0, 0)),
            "an unpriced asset"
        );
    }

    function test_eachVenueReadsBackWithItsSettingsAndWhetherItsOpaque() public view {
        (address adapter, address target, bool opaque, bytes memory settings) = reader.venue(catalog, 5, SLIPSTREAM);
        assertEq(
            abi.encode(adapter, target, opaque, settings),
            abi.encode(address(slipstream), address(router), false, pools())
        );

        (adapter, target, opaque, settings) = reader.venue(catalog, 5, KYBER);
        assertEq(abi.encode(adapter, target, opaque, settings), abi.encode(address(kyber), kyberRouter, true, ""));

        (adapter, target, opaque, settings) = reader.venue(catalog, 5, ZEROX);
        assertEq(
            abi.encode(adapter, target, opaque, settings),
            abi.encode(address(zeroEx), allowanceHolder, true, abi.encodePacked(settler))
        );
    }

    function test_aFeedsOwnDecimalsAreRecorded() public {
        Catalog.Init memory init = catalogInit();
        feeds[0].setDecimals(6);

        address published = catalogs.publish(abi.encode(init));

        assertEq(reader.asset(published, STOCK0).feedDecimals, 6);
    }

    function test_publishingMarksTheCatalog() public {
        assertTrue(catalogs.isCatalog(catalog), "published");
        assertFalse(catalogs.isCatalog(makeAddr("anything else")), "anything else");
    }

    function test_publishingTheSameCatalogAgainChangesNothing() public {
        vm.recordLogs();

        address again = catalogs.publish(abi.encode(catalogInit()));

        assertEq(again, catalog, "the same address");
        Vm.Log[] memory logs = vm.getRecordedLogs();
        assertEq(logs.length, 0, "no event");
    }

    function test_anotherVersionIsRefused() public {
        Catalog.Init memory init = catalogInit();
        init.version = 1;

        vm.expectRevert(abi.encodeWithSelector(Catalog.UnsupportedVersion.selector, 1));
        catalogs.publish(abi.encode(init));
    }

    function test_noCashTokenIsRefused() public {
        Catalog.Init memory init = catalogInit();
        init.cash = address(0);

        vm.expectRevert(abi.encodeWithSelector(Catalog.InvalidAsset.selector, address(0)));
        catalogs.publish(abi.encode(init));
    }

    function test_cashListedAsAnAssetIsRefused() public {
        Catalog.Init memory init = catalogInit();
        init.assets[2].token = address(usdc);

        vm.expectRevert(abi.encodeWithSelector(Catalog.InvalidAsset.selector, address(usdc)));
        catalogs.publish(abi.encode(init));
    }

    function test_anAssetListedTwiceIsRefused() public {
        Catalog.Init memory init = catalogInit();
        init.assets[4].token = address(stocks[0]);

        vm.expectRevert(abi.encodeWithSelector(Catalog.InvalidAsset.selector, address(stocks[0])));
        catalogs.publish(abi.encode(init));
    }

    function test_aPricedAssetWithoutAFeedIsRefused() public {
        Catalog.Init memory init = catalogInit();
        init.assets[0].price.source = address(0);

        vm.expectRevert(abi.encodeWithSelector(Catalog.InvalidPrice.selector, address(stocks[0])));
        catalogs.publish(abi.encode(init));
    }

    function test_anUnpricedAssetWithASourceIsRefused() public {
        Catalog.Init memory init = catalogInit();
        init.assets[UNPRICED].price.source = address(source);

        vm.expectRevert(abi.encodeWithSelector(Catalog.InvalidPrice.selector, address(unpriced)));
        catalogs.publish(abi.encode(init));
    }

    function test_anUnknownPriceKindIsRefused() public {
        Catalog.Init memory init = catalogInit();
        init.assets[0].price.kind = 3;

        vm.expectRevert(abi.encodeWithSelector(Catalog.InvalidPrice.selector, address(stocks[0])));
        catalogs.publish(abi.encode(init));
    }

    function test_unknownMarketHoursAreRefused() public {
        Catalog.Init memory init = catalogInit();
        init.assets[0].price.marketHours = 2;

        vm.expectRevert(abi.encodeWithSelector(Catalog.InvalidPrice.selector, address(stocks[0])));
        catalogs.publish(abi.encode(init));
    }

    function test_aFeedWithMoreThan18DecimalsIsRefused() public {
        Catalog.Init memory init = catalogInit();
        feeds[1].setDecimals(19);

        vm.expectRevert(abi.encodeWithSelector(Catalog.InvalidPrice.selector, address(stocks[1])));
        catalogs.publish(abi.encode(init));
    }

    function test_aTokenWithoutDecimalsIsRefused() public {
        Catalog.Init memory init = catalogInit();
        address noToken = makeAddr("not a token");
        init.assets[0].token = noToken;

        vm.expectRevert(abi.encodeWithSelector(Catalog.InvalidDecimals.selector, noToken));
        catalogs.publish(abi.encode(init));
    }

    function test_aVenueWithoutAnAdapterIsRefused() public {
        Catalog.Init memory init = catalogInit();
        init.venues[1].adapter = address(0);

        vm.expectRevert(abi.encodeWithSelector(Catalog.InvalidVenue.selector, kyberRouter));
        catalogs.publish(abi.encode(init));
    }

    function test_theSameVenueListedTwiceIsRefused() public {
        Catalog.Init memory init = catalogInit();
        init.venues[2] = init.venues[1];

        vm.expectRevert(abi.encodeWithSelector(Catalog.InvalidVenue.selector, kyberRouter));
        catalogs.publish(abi.encode(init));
    }

    function test_settingsTheAdapterRefusesAreRefused() public {
        Catalog.Init memory init = catalogInit();
        init.venues[2].settings = "";

        vm.expectRevert(IVenue.InvalidSettings.selector);
        catalogs.publish(abi.encode(init));
    }

    function test_aFeeScheduleNamingNoRecipientIsRefused() public {
        Catalog.Init memory init = catalogInit();
        address schedule = address(new TestFeeSchedule(address(0), 0));
        init.fee = Catalog.Fee(schedule, "");

        vm.expectRevert(abi.encodeWithSelector(Catalog.InvalidFee.selector, schedule));
        catalogs.publish(abi.encode(init));
    }

    function test_feeSettingsWithoutAScheduleAreRefused() public {
        Catalog.Init memory init = catalogInit();
        init.fee = Catalog.Fee(address(0), abi.encode(treasury, FEE_BPS));

        vm.expectRevert(abi.encodeWithSelector(Catalog.InvalidFee.selector, address(0)));
        catalogs.publish(abi.encode(init));
    }

    function test_aScheduleThatIsntAContractIsRefused() public {
        Catalog.Init memory init = catalogInit();
        address notASchedule = makeAddr("not a schedule");
        init.fee = Catalog.Fee(notASchedule, abi.encode(treasury, FEE_BPS));

        vm.expectRevert(abi.encodeWithSelector(Catalog.InvalidPlugin.selector, notASchedule));
        catalogs.publish(abi.encode(init));
    }

    function test_aScheduleThatDoesntSayItIsOneIsRefused() public {
        Catalog.Init memory init = catalogInit();
        init.fee = Catalog.Fee(address(usdc), abi.encode(treasury, FEE_BPS));

        vm.expectRevert(abi.encodeWithSelector(Catalog.InvalidPlugin.selector, address(usdc)));
        catalogs.publish(abi.encode(init));
    }

    function test_anAdapterThatDoesntSayItIsOneIsRefused() public {
        Catalog.Init memory init = catalogInit();
        init.venues[1].adapter = address(usdc);

        vm.expectRevert(abi.encodeWithSelector(Catalog.InvalidPlugin.selector, address(usdc)));
        catalogs.publish(abi.encode(init));
    }

    function test_aPriceSourceThatDoesntSayItIsOneIsRefused() public {
        Catalog.Init memory init = catalogInit();
        init.assets[SOURCED].price.source = address(usdc);

        vm.expectRevert(abi.encodeWithSelector(Catalog.InvalidPlugin.selector, address(usdc)));
        catalogs.publish(abi.encode(init));
    }

    function test_aCashLikeAssetReadsBackItsFlag() public {
        Catalog.Init memory init = catalogInit();
        init.assets[SOURCED].flags = Catalog.CASH_LIKE;

        address published = catalogs.publish(abi.encode(init));

        assertEq(reader.asset(published, SOURCED).flags, Catalog.CASH_LIKE);
    }

    function test_aFlagWithNoMeaningIsRefused() public {
        Catalog.Init memory init = catalogInit();
        init.assets[STOCK0].flags = 2;

        vm.expectRevert(abi.encodeWithSelector(Catalog.InvalidFlags.selector, address(stocks[0])));
        catalogs.publish(abi.encode(init));
    }

    function test_theSameCatalogOnAnotherChainIsAnotherCatalog() public {
        address here = catalogs.addressOf(abi.encode(catalogInit()));

        vm.chainId(84_532);

        assertTrue(catalogs.addressOf(abi.encode(catalogInit())) != here);
    }

    function test_aCatalogOfMoreThan255AssetsReadsBackItsLast() public {
        Catalog.Init memory init = catalogInit();
        Catalog.Asset[] memory many = new Catalog.Asset[](300);
        for (uint256 i; i < 300; ++i) {
            many[i] = Catalog.Asset(
                address(new TestToken("A", 8)), Catalog.Price(Catalog.UNPRICED, Catalog.ALWAYS, address(0)), 0
            );
        }
        init.assets = many;

        address published = catalogs.publish(abi.encode(init));

        assertEq(reader.header(published).assets, 300, "count");
        assertEq(reader.asset(published, 299).token, many[299].token, "the last");
    }

    function test_settingsTheScheduleRefusesAreRefused() public {
        Catalog.Init memory init = catalogInit();
        init.fee = Catalog.Fee(address(fees), abi.encode(treasury, uint16(101)));

        vm.expectRevert(BpsFee.InvalidSettings.selector);
        catalogs.publish(abi.encode(init));
    }

    function test_aCatalogPricingCashReadsBackItsFeed() public {
        Catalog.Init memory init = catalogInit();
        TestFeed cashFeed = new TestFeed();
        init.cashPrice = Catalog.Price(Catalog.CHAINLINK, Catalog.ALWAYS, address(cashFeed));

        Catalog.Header memory header = reader.header(catalogs.publish(abi.encode(init)));

        assertEq(header.cash.kind, Catalog.CHAINLINK, "cash on a feed");
        assertEq(header.cash.source, address(cashFeed), "its feed");
        assertEq(header.cash.feedDecimals, 8, "its decimals");
        assertEq(header.sequencerFeed, address(sequencer), "the sequencer feed after it");
    }
}
