// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {AgentConfig} from "../../src/lib/AgentConfig.sol";
import {Judge} from "../../src/lib/Judge.sol";
import {Outcome} from "../../src/lib/Outcome.sol";
import {TradeMath} from "../../src/lib/TradeMath.sol";
import {FairPrice} from "../../src/rules/FairPrice.sol";
import {GuardTest} from "../utils/GuardTest.sol";
import {JudgeHarness} from "../utils/Harnesses.sol";

/// @notice Properties over any amounts: a buy through the whole guard passes exactly when its loss is within the 1%
/// collar; the outcome's loss is what the totals say; an unpriced operation carries no value; a single asset never
/// moves without cash the other way; a ledger only decays.
contract TradeGuardFuzzTest is GuardTest {
    JudgeHarness internal judge = new JudgeHarness();

    function setUp() public override {
        super.setUp();
        configure(trader());
    }

    /// @dev Buying `shares` of stock 0 ($100) for `cost`, within the trade size and the cash limits.
    function testFuzz_aBuyPassesExactlyWithinTheCollar(uint256 cost, uint256 shares) public {
        cost = bound(cost, 5e6, 990e6);
        shares = bound(shares, 0.05e8, 9.9e8);
        uint256 value = shares * 100e18 / 1e8;
        uint256 lost = cost * 1e12 > value ? cost * 1e12 - value : 0;
        uint256 traded = value > cost * 1e12 ? value : cost * 1e12;
        vm.assume(value >= 5e18 && value <= 1000e18);

        bytes memory context = pre(buy(address(stocks[0]), cost, shares));
        if (lost * TradeMath.BPS > 100 * traded) vm.expectRevert(FairPrice.UnfairPrice.selector);
        post(context);
    }

    function testFuzz_theLossIsWhatTheTotalsSay(uint128 cashBefore, uint128 spent, uint64 shares, uint96 price)
        public
        view
    {
        vm.assume(spent <= cashBefore && shares > 0 && price > 0);
        Judge.Input memory input = _input(cashBefore, cashBefore - spent, 0, shares, price, true);

        Outcome memory outcome = judge.value(input, true);

        assertEq(outcome.lost, outcome.totalBefore > outcome.totalAfter ? outcome.totalBefore - outcome.totalAfter : 0);
        assertGe(outcome.traded, uint256(spent) * 1e12, "at least the cash that left");
    }

    function testFuzz_anUnpricedOperationCarriesNoValue(uint128 cashBefore, uint128 spent, uint64 shares) public view {
        vm.assume(spent <= cashBefore && shares > 0);
        Outcome memory outcome = judge.value(_input(cashBefore, cashBefore - spent, 0, shares, 0, false), false);
        assertEq(outcome.totalBefore + outcome.totalAfter + outcome.lost + outcome.traded, 0);
    }

    function testFuzz_aSingleAssetNeverMovesWithoutCashTheOtherWay(
        uint128 cashBefore,
        uint128 cashAfter,
        uint64 before,
        uint64 afterward
    ) public {
        vm.assume(before != afterward);
        bool grew = afterward > before;
        bool cashOpposite = grew ? cashAfter < cashBefore : cashAfter > cashBefore;
        Judge.Input memory input = _input(cashBefore, cashAfter, before, afterward, 100e18, true);

        if (!cashOpposite) vm.expectRevert(Judge.NoCashSide.selector);
        judge.checkMoves(input);
    }

    function testFuzz_aLedgerOnlyDecays(uint128 used, uint32 window, uint32 elapsed) public pure {
        vm.assume(window > 0);
        uint256 left = TradeMath.decayed(used, 0, elapsed, window);
        assertLe(left, used, "never grows");
        if (elapsed >= window) assertEq(left, 0, "gone after its window");
    }

    function _input(
        uint256 cashBefore,
        uint256 cashAfter,
        uint256 before,
        uint256 afterward,
        uint256 price,
        bool priced
    ) private pure returns (Judge.Input memory input) {
        input.mode = AgentConfig.BOTH;
        input.prices = AgentConfig.Prices(true, 26 hours, 80 hours);
        input.cashBefore = cashBefore;
        input.cashAfter = cashAfter;
        input.cashDecimals = 6;
        input.cashPrice = 1e18;
        input.time = NOW;
        input.assets = new Judge.Asset[](1);
        input.assets[0] = Judge.Asset(0, address(0x5700c), 8, priced, true, before, afterward, price, NOW, true);
    }
}
