// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {PolicyStorage} from "namera/policies/lib/PolicyStorage.sol";

import {AgentConfig} from "../../src/lib/AgentConfig.sol";
import {GuardTest} from "../utils/GuardTest.sol";
import {Rules} from "../utils/Rules.sol";
import {TestToken} from "../utils/StandIns.sol";
import {GuardHandler} from "./handlers/GuardHandler.sol";

/// @notice Whatever an agent's operations do, at any rate and over any days: the cash it spends in a day stays within
/// its daily budget, what it loses to prices within its slippage budget, and no operation leaves an allowance.
contract TradeGuardInvariantTest is GuardTest {
    uint128 internal constant DAILY_CASH = 3000e6;
    uint128 internal constant SLIPPAGE = 50e18;

    GuardHandler internal handler;

    function setUp() public override {
        super.setUp();
        handler = new GuardHandler(guard, router, usdc, [stocks[0], stocks[1]], SESSION);
        AgentConfig.Init memory init = trader();
        init.hook = address(handler);
        init.dailyCash = DAILY_CASH;
        init.maxCashIn = 2000e6;
        init.ruleSets[0].rules = abi.encodePacked(
            Rules.tradeSize(1e18, 2000e18), Rules.fairPrice(500, 500), Rules.slippageBudget(SLIPPAGE, 7 days)
        );
        handler.configure(abi.encode(init));
        usdc.mint(address(handler), 1_000_000e6);

        targetContract(address(handler));
        bytes4[] memory actions = new bytes4[](3);
        (actions[0], actions[1], actions[2]) = (handler.buy.selector, handler.sell.selector, handler.wait.selector);
        targetSelector(FuzzSelector(address(handler), actions));
    }

    function invariant_aDaysCashStaysWithinItsBudget() public view {
        assertLe(guard.spent(AGENT, address(handler), address(handler), block.timestamp), DAILY_CASH);
    }

    function invariant_lossesStayWithinTheSlippageBudget() public view {
        (uint256 used,) =
            rules.slippageLedger(address(guard), PolicyStorage.configKey(AGENT, address(handler)), address(handler));
        assertLe(used, SLIPPAGE);
    }

    function invariant_noAllowanceIsLeft() public view {
        assertEq(usdc.allowance(address(handler), address(router)), 0, "USDC");
        assertEq(stocks[0].allowance(address(handler), address(router)), 0, "stock 0");
        assertEq(stocks[1].allowance(address(handler), address(router)), 0, "stock 1");
    }

    function invariant_aStockTheAgentOnlyHoldsNeverMoves() public view {
        assertEq(TestToken(stocks[2]).balanceOf(address(handler)), 0);
    }

    /// @dev The handler's own path: a fair buy is included and one 10% over is refused, so the runs above judge
    /// both outcomes.
    function test_theHandlerIncludesAFairBuyAndRefusesAnUnfairOne() public {
        handler.buy(0, 100e6, 1000);
        handler.buy(0, 100e6, 0);
        assertEq(abi.encode(handler.included(), handler.refused()), abi.encode(uint256(1), uint256(1)));
    }
}
