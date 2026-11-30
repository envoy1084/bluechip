// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {UserOpCalls} from "namera/policies/lib/UserOpCalls.sol";

import {TradeGuard} from "../../../src/TradeGuard.sol";
import {TradeCalls} from "../../utils/TradeCalls.sol";
import {TradeGuardTest} from "../../utils/TradeGuardTest.sol";

/// @notice Every approval an operation makes must be spent to 0 by the time it ends: a route that took less than it was
/// approved for would leave an allowance any later call through that spender could take.
contract TradeGuardAllowancesTest is TradeGuardTest {
    function setUp() public override {
        super.setUp();
        configure(SESSION, tradeRules());
    }

    function test_anApprovalLeftUnspentReverts() public {
        bytes memory context = begin();
        leaveAllowance(address(usdc), router);
        buy(0, 100e6, 1e8);

        vm.expectRevert(abi.encodeWithSelector(TradeGuard.AllowanceLeft.selector, address(usdc), router));
        finish(context);
    }

    function test_everyApprovalOfASplitOperationIsChecked() public {
        UserOpCalls.Call[] memory calls = new UserOpCalls.Call[](2);
        calls[0] = TradeCalls.approve(address(usdc), router, 1);
        calls[1] = TradeCalls.approve(address(usdc), kyberRouter, 1);
        bytes memory context = begin(SESSION, calls);
        leaveAllowance(address(usdc), kyberRouter);
        buy(0, 100e6, 1e8);

        vm.expectRevert(abi.encodeWithSelector(TradeGuard.AllowanceLeft.selector, address(usdc), kyberRouter));
        finish(context);
    }

    function test_anApprovalLeftUnspentRevertsEvenIfNothingMoved() public {
        bytes memory context = begin();
        leaveAllowance(address(usdc), router);

        vm.expectRevert(abi.encodeWithSelector(TradeGuard.AllowanceLeft.selector, address(usdc), router));
        finish(context);
    }

    function test_anAllowanceTheOperationDidntGiveIsNotItsToClear() public {
        leaveAllowance(address(usdc), makeAddr("an earlier spender"));
        bytes memory context = begin();
        buy(0, 100e6, 1e8);

        finish(context);
    }

    /// @dev The account leaves `spender` an allowance of `token`, as a route spending less than its approval would.
    function leaveAllowance(address token, address spender) internal {
        vm.prank(account);
        (bool ok,) = token.call(abi.encodeWithSignature("approve(address,uint256)", spender, 1));
        assertTrue(ok);
    }
}
