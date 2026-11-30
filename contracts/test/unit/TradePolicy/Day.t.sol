// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {TradeConfig} from "../../../src/lib/TradeConfig.sol";
import {Agents} from "../../utils/Agents.sol";
import {TradeCalls} from "../../utils/TradeCalls.sol";
import {TradePolicyTest} from "../../utils/TradePolicyTest.sol";

/// @notice The daily budget (Momentum: $2,000 of buys a UTC day), charged to the day the agent states and kept per
/// agent, so every session of one agent shares it.
contract TradePolicyDayTest is TradePolicyTest {
    uint256 internal constant TOMORROW = NOW + 1 days;
    /// @dev UTC day 20,788: `[1,796,083,200, 1,796,169,599]`.
    uint256 internal constant VALID_TOMORROW = (uint256(1_796_083_200) << 208) | (uint256(1_796_169_599) << 160);

    function test_aBuyWithoutAStatedTimeFails() public {
        assertEq(check(SESSION, TradeCalls.executeWithoutTime(buyNvda(100e6))), FAILED);
    }

    function test_aSaleWithoutAStatedTimePasses() public {
        assertEq(check(SESSION, TradeCalls.executeWithoutTime(sellNvda(1e8))), VALID);
    }

    function test_buysUpToTheBudgetPass() public {
        spend(4, 500e6);

        assertEq(spentToday(), 2000e6);
    }

    function test_aBuyPastTheBudgetFails() public {
        spend(4, 500e6);

        assertEq(check(buyNvda(1), NOW), FAILED);
        assertEq(spentToday(), 2000e6, "a refused buy isn't charged");
    }

    function test_theNextDayStartsAgain() public {
        spend(4, 500e6);

        assertEq(check(buyNvda(500e6), TOMORROW), VALID_TOMORROW);
        assertEq(policy.spent(SESSION, multiplexer, account, TOMORROW), 500e6);
    }

    function test_aBuyForAnEarlierDayThanOneChargedFails() public {
        check(buyNvda(100e6), TOMORROW);

        assertEq(check(buyNvda(100e6), NOW), FAILED);
    }

    function test_aRenewedSessionOfTheSameAgentKeepsTheDay() public {
        spend(3, 500e6);
        bytes32 renewal = keccak256("session: momentum, renewed");
        configure(renewal, Agents.momentum());

        assertEq(policy.spent(renewal, multiplexer, account, NOW), 1500e6, "read through the new session");
        assertEq(check(renewal, TradeCalls.execute(buyNvda(500e6 + 1), NOW)), FAILED, "$500 is left today");
    }

    function test_anotherAgentStartsItsDayAtZero() public {
        spend(4, 500e6);
        bytes32 other = keccak256("session: another agent");
        TradeConfig.Init memory init = Agents.momentum();
        init.agent = keccak256("agent: another");
        configure(other, init);

        assertEq(check(other, TradeCalls.execute(buyNvda(500e6), NOW)), VALID_TODAY);
    }

    function test_anotherMultiplexerDoesntChargeTheAgentsDay() public {
        address otherMultiplexer = makeAddr("another multiplexer");
        vm.prank(otherMultiplexer);
        policy.initializeWithMultiplexer(account, SESSION, Agents.encode(Agents.momentum()));

        checkAs(otherMultiplexer, SESSION, TradeCalls.execute(buyNvda(500e6), NOW));

        assertEq(spentToday(), 0);
    }

    /// @dev `operations` buys of `usdc` each, today, all passing.
    function spend(uint256 operations, uint256 usdc) internal {
        for (uint256 i; i < operations; ++i) {
            assertEq(check(buyNvda(usdc), NOW), VALID_TODAY, "within the budget");
        }
    }
}
