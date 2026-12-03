// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {Test} from "forge-std/Test.sol";

import {CashLedger} from "../../../src/core/libraries/CashLedger.sol";

/// @notice `CashLedger`: one word per agent, the cash spent on the latest UTC day charged.
contract CashLedgerTest is Test {
    /// @dev Monday 2026-11-30 13:20 UTC, and that day's number.
    uint256 internal constant NOW = 1_796_040_000;
    uint256 internal constant TODAY = NOW / 1 days;

    function test_anEmptyWordHasSpentNothing() public pure {
        assertEq(CashLedger.spentOn(0, NOW), 0);
    }

    function test_todaysWordSaysWhatWasSpentToday() public pure {
        assertEq(CashLedger.spentOn(TODAY << 128 | 40e6, NOW), 40e6);
    }

    function test_yesterdaysWordHasSpentNothingToday() public pure {
        assertEq(CashLedger.spentOn((TODAY - 1) << 128 | 40e6, NOW), 0);
    }

    function test_theDayEndsAtMidnightUtc() public pure {
        uint256 word = TODAY << 128 | 40e6;
        uint256 lastSecond = (TODAY + 1) * 1 days - 1;

        assertEq(CashLedger.spentOn(word, lastSecond), 40e6, "the day's last second");
        assertEq(CashLedger.spentOn(word, lastSecond + 1), 0, "the next day's first");
    }

    function test_chargingTodayAddsToToday() public pure {
        (uint256 word, uint256 used) = CashLedger.charge(TODAY << 128 | 40e6, NOW, 10e6);

        assertEq(used, 50e6);
        assertEq(word, TODAY << 128 | 50e6);
    }

    function test_chargingOnANewDayStartsAgain() public pure {
        (uint256 word, uint256 used) = CashLedger.charge((TODAY - 1) << 128 | 40e6, NOW, 10e6);

        assertEq(used, 10e6);
        assertEq(word, TODAY << 128 | 10e6);
    }

    function test_anArmedWordSaysWhatWasSpentToday() public pure {
        assertEq(CashLedger.spentOn(CashLedger.ARMED | TODAY << 128 | 40e6, NOW), 40e6);
    }

    function test_chargingKeepsTheWordArmed() public pure {
        (uint256 word,) = CashLedger.charge(CashLedger.arm(0), NOW, 10e6);

        assertEq(word, CashLedger.ARMED | TODAY << 128 | 10e6);
    }

    function test_aNewWordIsntArmed() public pure {
        assertFalse(CashLedger.armed(0));
    }

    function test_carryingMoreThanTodaysSpendRaisesIt() public pure {
        assertEq(
            CashLedger.carry(CashLedger.ARMED | TODAY << 128 | 10e6, NOW, 40e6), CashLedger.ARMED | TODAY << 128 | 40e6
        );
    }

    function test_carryingLessThanTodaysSpendChangesNothing() public pure {
        assertEq(CashLedger.carry(TODAY << 128 | 40e6, NOW, 10e6), TODAY << 128 | 40e6);
    }

    function test_carryingOverYesterdaysWordStartsToday() public pure {
        assertEq(CashLedger.carry((TODAY - 1) << 128 | 90e6, NOW, 10e6), TODAY << 128 | 10e6);
    }

    function testFuzz_carryingNeverLowersTodaysSpend(uint128 ours, uint128 theirs, bool armed) public pure {
        uint256 word = (armed ? CashLedger.ARMED : 0) | TODAY << 128 | ours;

        uint256 carried = CashLedger.carry(word, NOW, theirs);

        assertEq(CashLedger.spentOn(carried, NOW), ours > theirs ? ours : theirs, "the larger");
        assertEq(CashLedger.armed(carried), armed, "armed as it was");
    }
}
