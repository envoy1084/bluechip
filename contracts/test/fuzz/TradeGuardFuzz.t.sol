// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {TradeGuard} from "../../src/core/TradeGuard.sol";
import {AgentConfig} from "../../src/core/libraries/AgentConfig.sol";
import {Moves} from "../../src/core/libraries/Moves.sol";
import {TradeMath} from "../../src/core/libraries/TradeMath.sol";
import {Outcome} from "../../src/interfaces/types/Outcome.sol";
import {FairPrice} from "../../src/rules/standard/FairPrice.sol";
import {GuardTest} from "../utils/GuardTest.sol";
import {MovesHarness} from "../utils/Harnesses.sol";
import {TestToken} from "../utils/StandIns.sol";

/// @notice Properties over any amounts: a buy through the whole guard passes exactly when its loss is within the 1%
/// collar; a fee passes exactly up to the catalog's maximum, for cash of any decimals; the outcome's loss is what the
/// totals say; an unpriced operation carries no value; a single asset never moves without cash the other way; a ledger
/// only decays.
contract TradeGuardFuzzTest is GuardTest {
    MovesHarness internal judge = new MovesHarness();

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

    /// @dev A fair buy of stock 0 ($100) for `cost` in cash of `decimals`, paying a fee up to the catalog's 0.5% of it,
    /// or one unit over.
    function testFuzz_aFeePassesExactlyUpToTheMaximum(uint8 decimals, uint256 cost, uint256 fee, bool over) public {
        decimals = uint8(bound(decimals, 0, 18));
        uint256 unit = 10 ** decimals;
        usdc = new TestToken("CASH", decimals);
        usdc.mint(account, 2000 * unit);
        AgentConfig.Init memory init = trader();
        init.catalog = catalogs.publish(abi.encode(catalogInit()));
        // At most 1,000 units of cash per operation and 5,000 a day, in these decimals.
        // forge-lint: disable-next-line(unsafe-typecast)
        (init.maxCashIn, init.dailyCash) = (uint128(1000 * unit), uint128(5000 * unit));
        configure(init);

        cost = bound(cost, 5 * unit, 990 * unit);
        uint256 maximum = cost * FEE_BPS / TradeMath.BPS;
        fee = over ? maximum + 1 : bound(fee, 0, maximum);
        // $100 a share: a share (8 decimals) per 100 units of cash, rounded down.
        uint256 shares = cost * 1e6 / unit;

        bytes memory context = pre(withFee(buy(address(stocks[0]), cost, shares), fee));
        if (over) vm.expectRevert(TradeGuard.OverFee.selector);
        post(context);
    }

    function testFuzz_theLossIsWhatTheTotalsSay(uint128 cashBefore, uint128 spent, uint64 shares, uint96 price)
        public
        view
    {
        vm.assume(spent <= cashBefore && shares > 0 && price > 0);
        Moves.Input memory input = _input(cashBefore, cashBefore - spent, 0, shares, price, true);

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
        Moves.Input memory input = _input(cashBefore, cashAfter, before, afterward, 100e18, true);

        if (!cashOpposite) vm.expectRevert(Moves.NoCashSide.selector);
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
    ) private pure returns (Moves.Input memory input) {
        input.mode = AgentConfig.BOTH;
        input.prices = AgentConfig.Prices(true, 26 hours, 80 hours);
        input.cashBefore = cashBefore;
        input.cashAfter = cashAfter;
        input.cashDecimals = 6;
        input.cashPrice = 1e18;
        (input.cashUpdatedAt, input.cashOpen) = (NOW, true);
        input.time = NOW;
        input.assets = new Moves.Asset[](1);
        input.assets[0] = Moves.Asset(0, address(0x5700c), 8, priced, true, 0, before, afterward, price, NOW, true);
    }
}
