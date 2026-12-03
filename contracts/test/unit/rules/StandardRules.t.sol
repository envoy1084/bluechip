// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {Test} from "forge-std/Test.sol";

import {
    BOUNDS_LOSS,
    BOUNDS_UNITS,
    IRuleSet,
    NEEDS_ALL_PRICED,
    NEEDS_PORTFOLIO,
    NEEDS_TRADABLE_PRICED
} from "../../../src/interfaces/IRuleSet.sol";
import {Holding, Outcome} from "../../../src/interfaces/types/Outcome.sol";
import {StandardRules} from "../../../src/rules/StandardRules.sol";
import {CashReserve} from "../../../src/rules/standard/CashReserve.sol";
import {FairPrice} from "../../../src/rules/standard/FairPrice.sol";
import {Rebalance} from "../../../src/rules/standard/Rebalance.sol";
import {SlippageBudget} from "../../../src/rules/standard/SlippageBudget.sol";
import {StockCap} from "../../../src/rules/standard/StockCap.sol";
import {StopLossFloor} from "../../../src/rules/standard/StopLossFloor.sol";
import {TradeSize} from "../../../src/rules/standard/TradeSize.sol";
import {UnitLimits} from "../../../src/rules/standard/UnitLimits.sol";
import {Rules} from "../../utils/Rules.sol";

/// @notice bluechip's standard rule set: what `validate` says each rule needs and bounds and what it refuses, and each
/// rule judging an outcome through `check`, with the ledgers it keeps. The agent has two assets: STOCK (8 decimals,
/// $100) and OTHER (8 decimals, $50); the account starts with $1,000 in cash.
contract StandardRulesTest is Test {
    /// @dev Monday 2026-11-30 13:20 UTC.
    uint256 internal constant NOW = 1_796_040_000;
    address internal constant STOCK = address(0x5700c);
    address internal constant OTHER = address(0x07e4);
    bytes32 internal constant KEY = keccak256("agent under its hook");

    StandardRules internal rules = new StandardRules();
    address internal account = makeAddr("account");

    // validate.

    /// @dev A collar judges one operation, which an agent repeats as often as it likes: no bound across them.
    function test_tradeRulesNeedNothingAndBoundNoLossAcrossOperations() public view {
        (uint256 needs, uint256 bounds) =
            rules.validate(abi.encodePacked(Rules.tradeSize(5e18, 1000e18), Rules.fairPrice(100, 50)), assets(), 0);
        assertEq(abi.encode(needs, bounds), abi.encode(uint256(0), uint256(0)));
    }

    function test_aRebalanceBoundsNoLossAcrossOperations() public view {
        (, uint256 bounds) = rules.validate(Rules.rebalance(2500, targets(5000, 2500), 500, 200, 10, 100), assets(), 1);
        assertEq(bounds, 0);
    }

    function test_aTradeSizeAloneBoundsNoLoss() public view {
        (, uint256 bounds) = rules.validate(Rules.tradeSize(5e18, 1000e18), assets(), 0);
        assertEq(bounds, 0);
    }

    function test_aSlippageBudgetBoundsLoss() public view {
        (, uint256 bounds) = rules.validate(Rules.slippageBudget(40e18, 7 days), assets(), 0);
        assertEq(bounds, BOUNDS_LOSS);
    }

    function test_portfolioRulesNeedThePortfolioScopeAndEveryAssetPriced() public view {
        (uint256 needs,) = rules.validate(abi.encodePacked(Rules.stockCap(3000), Rules.cashReserve(1000)), assets(), 1);
        assertEq(needs, NEEDS_PORTFOLIO | NEEDS_ALL_PRICED);
    }

    function test_aStopLossNeedsItsTradableAssetsPriced() public view {
        (uint256 needs,) = rules.validate(Rules.stopLossFloor(floors(90e18, 0)), assets(), 0);
        assertEq(needs, NEEDS_TRADABLE_PRICED);
    }

    function test_unitLimitsNeedNothingAndBoundUnits() public view {
        (uint256 needs, uint256 bounds) =
            rules.validate(Rules.unitLimits(units(1e8, 1e8), units(5e8, 5e8)), assets(), 0);
        assertEq(abi.encode(needs, bounds), abi.encode(uint256(0), BOUNDS_UNITS));
    }

    function test_noRulesAreValid() public view {
        (uint256 needs, uint256 bounds) = rules.validate("", assets(), 0);
        assertEq(abi.encode(needs, bounds), abi.encode(uint256(0), uint256(0)));
    }

    function test_anUnknownKindIsRefused() public {
        vm.expectRevert(abi.encodeWithSelector(StandardRules.InvalidRule.selector, 9));
        rules.validate(abi.encodePacked(uint8(9), uint16(0)), assets(), 0);
    }

    /// @dev A window of seconds empties itself every block, so it would bound one operation and nothing across them.
    function test_aSlippageWindowUnderAnHourIsRefused() public {
        vm.expectRevert(abi.encodeWithSelector(StandardRules.InvalidRule.selector, 7));
        rules.validate(Rules.slippageBudget(40e18, 1 hours - 1), assets(), 0);
    }

    function test_aSlippageWindowOfAnHourBoundsLoss() public view {
        (, uint256 bounds) = rules.validate(Rules.slippageBudget(40e18, 1 hours), assets(), 0);
        assertEq(bounds, 1);
    }

    function test_aRuleListedTwiceIsRefused() public {
        vm.expectRevert(abi.encodeWithSelector(StandardRules.InvalidRule.selector, 2));
        rules.validate(abi.encodePacked(Rules.fairPrice(100, 50), Rules.fairPrice(100, 50)), assets(), 0);
    }

    function test_aBodyOfTheWrongLengthIsRefused() public {
        vm.expectRevert(abi.encodeWithSelector(StandardRules.InvalidRule.selector, 5));
        rules.validate(Rules.stopLossFloor(new uint128[](1)), assets(), 0);
    }

    function test_aBodyRunningPastTheRulesIsRefused() public {
        vm.expectRevert(abi.encodeWithSelector(StandardRules.InvalidRule.selector, 2));
        rules.validate(abi.encodePacked(uint8(2), uint16(4), uint16(100)), assets(), 0);
    }

    function test_aCutHeaderIsRefused() public {
        vm.expectRevert(abi.encodeWithSelector(StandardRules.InvalidRule.selector, 0));
        rules.validate(hex"0200", assets(), 0);
    }

    function test_settingsOutOfRangeAreRefused() public {
        bytes[6] memory bad = [
            Rules.tradeSize(10e18, 5e18),
            Rules.fairPrice(10_001, 50),
            Rules.stockCap(10_001),
            Rules.cashReserve(10_001),
            Rules.slippageBudget(40e18, 0),
            Rules.unitLimits(units(5e8, 1e8), units(1e8, 1e8))
        ];
        uint8[6] memory kinds = [1, 2, 3, 4, 7, 8];
        for (uint256 i; i < bad.length; ++i) {
            vm.expectRevert(abi.encodeWithSelector(StandardRules.InvalidRule.selector, kinds[i]));
            rules.validate(bad[i], assets(), 1);
        }
    }

    function test_aRebalanceMixThatIsntTheWholePortfolioIsRefused() public {
        vm.expectRevert(abi.encodeWithSelector(StandardRules.InvalidRule.selector, 6));
        rules.validate(Rules.rebalance(1000, targets(4000, 4000), 500, 200, 10, 100), assets(), 1);
    }

    // check.

    function test_aTradeWithinTheTradeRulesPasses() public {
        rules.check(
            KEY, account, abi.encodePacked(Rules.tradeSize(5e18, 1000e18), Rules.fairPrice(100, 50)), buy(100.5e6)
        );
    }

    function test_aTradeOverTheLargestIsRefused() public {
        vm.expectRevert(abi.encodeWithSelector(TradeSize.OverTradeSize.selector, STOCK));
        rules.check(KEY, account, Rules.tradeSize(5e18, 50e18), buy(100e6));
    }

    function test_aTradeUnderTheSmallestIsRefused() public {
        vm.expectRevert(abi.encodeWithSelector(TradeSize.TooSmall.selector, STOCK));
        rules.check(KEY, account, Rules.tradeSize(200e18, 1000e18), buy(100e6));
    }

    function test_aTradePastTheCollarIsRefused() public {
        vm.expectRevert(FairPrice.UnfairPrice.selector);
        rules.check(KEY, account, Rules.fairPrice(100, 50), buy(101.5e6));
    }

    function test_aPausedTradeTakesThePausedCollar() public {
        Outcome memory outcome = buy(100.7e6);
        outcome.paused = true;
        vm.expectRevert(FairPrice.UnfairPrice.selector);
        rules.check(KEY, account, Rules.fairPrice(100, 50), outcome);
    }

    function test_aBuyPastTheStockCapIsRefused() public {
        vm.expectRevert(abi.encodeWithSelector(StockCap.OverStockCap.selector, STOCK));
        rules.check(KEY, account, Rules.stockCap(500), buy(100e6));
    }

    function test_cashSpentUnderTheReserveIsRefused() public {
        vm.expectRevert(CashReserve.UnderCashReserve.selector);
        rules.check(KEY, account, Rules.cashReserve(9500), buy(100e6));
    }

    function test_aSaleAboveItsFloorIsRefused() public {
        vm.expectRevert(abi.encodeWithSelector(StopLossFloor.AboveFloor.selector, STOCK));
        rules.check(KEY, account, Rules.stopLossFloor(floors(90e18, 0)), sale());
    }

    function test_aSaleAtItsFloorPasses() public {
        rules.check(KEY, account, Rules.stopLossFloor(floors(100e18, 0)), sale());
    }

    function test_aRebalanceWithinTheBandIsRefused() public {
        vm.expectRevert(Rebalance.NotNeeded.selector);
        rules.check(KEY, account, Rules.rebalance(9000, targets(1000, 0), 5000, 200, 10, 100), buy(100e6));
    }

    function test_aLossIsChargedToTheSlippageLedger() public {
        rules.check(KEY, account, Rules.slippageBudget(40e18, 7 days), buy(100.5e6));

        (uint256 used, uint256 updatedAt) = rules.slippageLedger(address(this), KEY, account);
        assertEq(abi.encode(used, updatedAt), abi.encode(uint256(0.5e18), NOW));
    }

    function test_aLossPastTheSlippageBudgetIsRefused() public {
        rules.check(KEY, account, Rules.slippageBudget(1e18, 7 days), buy(100.5e6));
        vm.expectRevert(SlippageBudget.OverSlippageBudget.selector);
        rules.check(KEY, account, Rules.slippageBudget(1e18, 7 days), buy(100.6e6));
    }

    function test_aLosslessTradeLeavesTheSlippageLedger() public {
        rules.check(KEY, account, Rules.slippageBudget(40e18, 7 days), buy(100e6));
        (, uint256 updatedAt) = rules.slippageLedger(address(this), KEY, account);
        assertEq(updatedAt, 0);
    }

    function test_eachCallerKeepsItsOwnLedger() public {
        rules.check(KEY, account, Rules.slippageBudget(40e18, 7 days), buy(100.5e6));

        (uint256 used,) = rules.slippageLedger(makeAddr("another guard"), KEY, account);
        assertEq(used, 0);
    }

    function test_unitsMovedAreChargedToTheDay() public {
        rules.check(KEY, account, Rules.unitLimits(units(2e8, 2e8), units(5e8, 5e8)), buy(100e6));
        assertEq(rules.unitsMoved(address(this), KEY, STOCK, account, NOW / 1 days), 1e8);
    }

    /// @dev The owner changed the agent's assets: STOCK is now its second. Its day's units follow the token.
    function test_aTokensUnitsFollowItAcrossAChangeOfTheAssetList() public {
        rules.check(KEY, account, Rules.unitLimits(units(2e8, 2e8), units(1e8, 1e8)), buy(100e6));
        Outcome memory again = buy(100e6);
        (again.holdings[0].index, again.holdings[1].index) = (1, 0);

        vm.expectRevert(abi.encodeWithSelector(UnitLimits.OverDailyUnits.selector, STOCK));
        rules.check(KEY, account, Rules.unitLimits(units(2e8, 2e8), units(1e8, 1e8)), again);
    }

    function test_unitsOverOneOperationAreRefused() public {
        vm.expectRevert(abi.encodeWithSelector(UnitLimits.OverOperationUnits.selector, STOCK));
        rules.check(KEY, account, Rules.unitLimits(units(0.5e8, 2e8), units(5e8, 5e8)), buy(100e6));
    }

    function test_unitsOverTheDayAreRefusedAndFreeTheNextDay() public {
        bytes memory limits = Rules.unitLimits(units(2e8, 2e8), units(1.5e8, 5e8));
        rules.check(KEY, account, limits, buy(100e6));

        vm.expectRevert(abi.encodeWithSelector(UnitLimits.OverDailyUnits.selector, STOCK));
        rules.check(KEY, account, limits, buy(100e6));

        Outcome memory tomorrow = buy(100e6);
        tomorrow.time = NOW + 1 days;
        rules.check(KEY, account, limits, tomorrow);
    }

    function test_anUnpricedOperationPassesTheValueRulesButKeepsItsUnitLimits() public {
        Outcome memory outcome = buy(1000e6);
        outcome.priced = false;
        outcome.holdings[0].price = 0;
        bytes memory everyValueRule =
            abi.encodePacked(Rules.tradeSize(5e18, 50e18), Rules.fairPrice(0, 0), Rules.slippageBudget(1, 7 days));

        rules.check(KEY, account, everyValueRule, outcome);

        vm.expectRevert(abi.encodeWithSelector(UnitLimits.OverOperationUnits.selector, STOCK));
        rules.check(KEY, account, Rules.unitLimits(units(0.5e8, 2e8), units(5e8, 5e8)), outcome);
    }

    /// @dev One STOCK share bought for `cost` from $1,000, OTHER held at 2 shares.
    function buy(uint256 cost) internal pure returns (Outcome memory outcome) {
        Holding[] memory holdings = new Holding[](2);
        holdings[0] = Holding(0, STOCK, 8, 0, 1e8, 100e18, 0);
        holdings[1] = Holding(1, OTHER, 8, 2e8, 2e8, 50e18, 0);
        outcome = _outcome(1000e6, 1000e6 - cost, holdings);
    }

    /// @dev One STOCK share sold for $100.
    function sale() internal pure returns (Outcome memory outcome) {
        Holding[] memory holdings = new Holding[](1);
        holdings[0] = Holding(0, STOCK, 8, 1e8, 0, 100e18, 0);
        outcome = _outcome(1000e6, 1100e6, holdings);
    }

    function _outcome(uint256 cashBefore, uint256 cashAfter, Holding[] memory holdings)
        private
        pure
        returns (Outcome memory outcome)
    {
        outcome.cashBefore = cashBefore;
        outcome.cashAfter = cashAfter;
        outcome.cashDecimals = 6;
        outcome.cashPrice = 1e18;
        outcome.holdings = holdings;
        outcome.priced = true;
        outcome.time = NOW;
        uint256 valueIn = cashAfter > cashBefore ? (cashAfter - cashBefore) * 1e12 : 0;
        uint256 valueOut = cashBefore > cashAfter ? (cashBefore - cashAfter) * 1e12 : 0;
        outcome.totalBefore = cashBefore * 1e12;
        outcome.totalAfter = cashAfter * 1e12;
        for (uint256 i; i < holdings.length; ++i) {
            uint256 before = holdings[i].before * holdings[i].price / 1e8;
            uint256 afterward = holdings[i].afterward * holdings[i].price / 1e8;
            outcome.totalBefore += before;
            outcome.totalAfter += afterward;
            if (afterward > before) valueIn += afterward - before;
            else valueOut += before - afterward;
        }
        outcome.lost = outcome.totalBefore > outcome.totalAfter ? outcome.totalBefore - outcome.totalAfter : 0;
        outcome.traded = valueIn > valueOut ? valueIn : valueOut;
    }

    function assets() internal pure returns (IRuleSet.AssetInfo[] memory list) {
        list = new IRuleSet.AssetInfo[](2);
        list[0] = IRuleSet.AssetInfo(true, true, 0);
        list[1] = IRuleSet.AssetInfo(true, false, 0);
    }

    function floors(uint128 a, uint128 b) internal pure returns (uint128[] memory list) {
        list = new uint128[](2);
        (list[0], list[1]) = (a, b);
    }

    function units(uint128 a, uint128 b) internal pure returns (uint128[] memory list) {
        list = new uint128[](2);
        (list[0], list[1]) = (a, b);
    }

    function targets(uint16 a, uint16 b) internal pure returns (uint16[] memory list) {
        list = new uint16[](2);
        (list[0], list[1]) = (a, b);
    }
}
