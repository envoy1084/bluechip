// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {Test} from "forge-std/Test.sol";

import {BpsFee} from "../../../src/fees/BpsFee.sol";
import {Holding, Outcome} from "../../../src/interfaces/types/Outcome.sol";

/// @notice `BpsFee`: its recipient, and the most an operation may pay, a share of what it traded in the cash token's
/// units (cash is USDC at $1 unless an example says otherwise).
contract BpsFeeTest is Test {
    BpsFee internal fees = new BpsFee();
    address internal treasury = makeAddr("treasury");
    bytes internal settings = abi.encode(treasury, uint16(50));

    function test_theRecipientIsTheSettings() public view {
        assertEq(fees.recipient(settings), treasury);
    }

    function test_aBuysMaximumIsItsShareOfTheCashSpent() public view {
        assertEq(fees.maxFee(outcome(1000e6, 900e6, 100e18, true), settings), 0.5e6);
    }

    function test_aSwitchsMaximumIsItsShareOfTheValueTraded() public view {
        assertEq(fees.maxFee(outcome(1000e6, 1000e6, 200e18, true), settings), 1e6);
    }

    function test_anUnpricedOperationsMaximumIsItsShareOfTheCashMoved() public view {
        assertEq(fees.maxFee(outcome(900e6, 1000e6, 0, false), settings), 0.5e6, "a sale");
        assertEq(fees.maxFee(outcome(1000e6, 900e6, 0, false), settings), 0.5e6, "a buy");
    }

    function test_cashPricedOffADollarIsConvertedAtItsPrice() public view {
        Outcome memory traded = outcome(1000e6, 900e6, 99e18, true);
        traded.cashPrice = 0.99e18;
        assertEq(fees.maxFee(traded, settings), 0.5e6);
    }

    function test_theMaximumRoundsDown() public view {
        assertEq(fees.maxFee(outcome(1000e6, 1000e6 - 399, 399e12, true), settings), 1);
    }

    function test_settingsOfAnotherLengthAreRefused() public {
        vm.expectRevert(BpsFee.InvalidSettings.selector);
        fees.recipient(abi.encodePacked(treasury, uint16(50)));
    }

    function test_noRecipientIsRefused() public {
        vm.expectRevert(BpsFee.InvalidSettings.selector);
        fees.recipient(abi.encode(address(0), uint16(50)));
    }

    function test_aMaximumOverOnePercentIsRefused() public {
        assertEq(fees.recipient(abi.encode(treasury, uint16(100))), treasury, "1%");
        vm.expectRevert(BpsFee.InvalidSettings.selector);
        fees.recipient(abi.encode(treasury, uint16(101)));
    }

    function outcome(uint256 cashBefore, uint256 cashAfter, uint256 traded, bool priced)
        internal
        pure
        returns (Outcome memory result)
    {
        result.cashBefore = cashBefore;
        result.cashAfter = cashAfter;
        result.cashDecimals = 6;
        result.cashPrice = 1e18;
        result.holdings = new Holding[](0);
        result.priced = priced;
        result.traded = traded;
    }
}
