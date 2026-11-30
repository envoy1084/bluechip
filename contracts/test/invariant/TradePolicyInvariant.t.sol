// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {Test} from "forge-std/Test.sol";

import {TradePolicy} from "../../src/TradePolicy.sol";
import {Agents} from "../utils/Agents.sol";
import {Base} from "../utils/Base.sol";
import {AgentHandler} from "./handlers/AgentHandler.sol";

/// @notice What holds for the Momentum agent ($500 per stock per operation, $2,000 of buys a UTC day) whatever it sends,
/// in whatever order, through whichever of its sessions.
contract TradePolicyInvariantTest is Test {
    uint256 internal constant MOST_PER_STOCK = 500e6;
    uint256 internal constant DAILY_BUDGET = 2000e6;

    AgentHandler internal handler;

    function setUp() public {
        TradePolicy policy = new TradePolicy(Base.USDC);
        address multiplexer = makeAddr("smart session");
        address account = makeAddr("account");
        bytes32 session = keccak256("session: momentum");
        vm.prank(multiplexer);
        policy.initializeWithMultiplexer(account, session, Agents.encode(Agents.momentum()));

        handler = new AgentHandler(policy, multiplexer, account, session);
        targetContract(address(handler));
    }

    function invariant_noDayIsChargedPastItsBudget() public view {
        for (uint256 day; day < handler.DAYS(); ++day) {
            assertLe(handler.accepted(day), DAILY_BUDGET, "a day's accepted buys");
        }
    }

    function invariant_noOperationPutMoreThanTheMostIntoOneStock() public view {
        assertLe(handler.largestAcceptedPerStock(), MOST_PER_STOCK);
    }

    function invariant_everySessionReportsWhatPassedOnTheLatestDay() public view {
        if (!handler.charged()) return;
        uint256 time = handler.START() + handler.latestDay() * 1 days;
        for (uint256 i; i < handler.sessionCount(); ++i) {
            assertEq(
                handler.policy().spent(handler.sessions(i), handler.multiplexer(), handler.account(), time),
                handler.accepted(handler.latestDay()),
                "spent, read through any session of the agent"
            );
        }
    }

    function invariant_noBuyIsAcceptedForADayBeforeOneAlreadyCharged() public view {
        assertEq(handler.acceptedForAnEarlierDay(), 0);
    }
}
