// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {Test} from "forge-std/Test.sol";

import {Holding, Valuation} from "../../../src/lib/Valuation.sol";
import {StopLossFloor} from "../../../src/rules/StopLossFloor.sol";
import {RulesHarness} from "../../utils/RulesHarness.sol";

/// @notice A Stop-loss guard sells a stock only at Chainlink's price at or under its floor. One stock, the second of
/// two markets, floored at $90.
contract StopLossFloorTest is Test {
    RulesHarness internal rules = new RulesHarness();
    address internal stock = makeAddr("stock");

    function test_aSaleAtTheFloorPasses() public view {
        rules.stopLossFloor(sale(90e8), floors(90e8));
    }

    function test_aSaleUnderTheFloorPasses() public view {
        rules.stopLossFloor(sale(89e8), floors(90e8));
    }

    function test_aSaleJustAboveTheFloorReverts() public {
        vm.expectRevert(abi.encodeWithSelector(StopLossFloor.AboveFloor.selector, stock));
        rules.stopLossFloor(sale(90e8 + 1), floors(90e8));
    }

    function test_aFloorOf0RefusesEverySale() public {
        vm.expectRevert(abi.encodeWithSelector(StopLossFloor.AboveFloor.selector, stock));
        rules.stopLossFloor(sale(1), floors(0));
    }

    function test_aBuyAboveTheFloorPasses() public view {
        Valuation memory valuation = sale(150e8);
        (valuation.holdings[0].before, valuation.holdings[0].afterward) = (1e8, 2e8);

        rules.stopLossFloor(valuation, floors(90e8));
    }

    /// @dev One share of `stock`, the second market, sold at `price`.
    function sale(uint256 price) internal view returns (Valuation memory valuation) {
        valuation.holdings = new Holding[](1);
        valuation.holdings[0] = Holding(1, stock, 2e8, 1e8, price);
    }

    /// @dev The first market never sold, the second floored at `floor`.
    function floors(uint64 floor) internal pure returns (StopLossFloor.Config memory limits) {
        limits.floors = new uint64[](2);
        limits.floors[1] = floor;
    }
}
