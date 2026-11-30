// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {Test} from "forge-std/Test.sol";

import {TradeGuard} from "../../src/TradeGuard.sol";
import {GuardConfig} from "../../src/lib/GuardConfig.sol";
import {Outcome} from "../../src/lib/Outcome.sol";
import {FairPrice} from "../../src/rules/FairPrice.sol";
import {SlippageBudget} from "../../src/rules/SlippageBudget.sol";
import {TradeSize} from "../../src/rules/TradeSize.sol";
import {TestFeed, TestToken} from "../utils/StandIns.sol";
import {GuardHandler} from "./handlers/GuardHandler.sol";

/// @notice What holds for an agent with $40 of slippage a week, whatever it trades, whenever, through whichever of its
/// sessions.
contract TradeGuardInvariantTest is Test {
    uint256 internal constant BUDGET = 40e6;
    uint256 internal constant WINDOW = 7 days;

    GuardHandler internal handler;

    function setUp() public {
        vm.warp(1_796_040_000);
        TestToken usdc = new TestToken("USDC", 6);
        TestFeed sequencer = new TestFeed();
        sequencer.set(0, block.timestamp - 2 hours, block.timestamp - 2 hours);
        TradeGuard guard = new TradeGuard(address(usdc), address(sequencer), 1 hours);
        TestToken stock = new TestToken("STOCK", 8);
        TestFeed feed = new TestFeed();
        feed.set(100e8, block.timestamp - 60, block.timestamp - 60);

        GuardConfig.Init memory init;
        init.version = GuardConfig.VERSION;
        init.mode = Outcome.BOTH;
        init.scope = GuardConfig.TRADED;
        init.prices = Outcome.Prices({tradeWhilePaused: false, liveAge: 26 hours, pausedAge: 80 hours});
        init.markets = new GuardConfig.Market[](1);
        init.markets[0] = GuardConfig.Market(address(stock), address(feed), true);
        // The budget under test; the fair price and trade size every agent carries, set wide open.
        init.rules = new GuardConfig.Rule[](3);
        init.rules[0] = GuardConfig.Rule(GuardConfig.TRADE_SIZE, abi.encode(TradeSize.Config(0, type(uint64).max)));
        init.rules[1] = GuardConfig.Rule(GuardConfig.FAIR_PRICE, abi.encode(FairPrice.Config(10_000, 10_000)));
        init.rules[2] = GuardConfig.Rule(
            GuardConfig.SLIPPAGE_BUDGET, abi.encode(SlippageBudget.Config(uint64(BUDGET), uint32(WINDOW)))
        );
        init.agent = keccak256("agent");

        address multiplexer = makeAddr("session hook");
        address account = makeAddr("account");
        bytes32 session = keccak256("session");
        vm.prank(multiplexer);
        guard.initializeWithMultiplexer(account, session, abi.encode(init));

        handler = new GuardHandler(guard, multiplexer, account, usdc, stock, feed, session, abi.encode(init));
        targetContract(address(handler));
    }

    /// @dev The budget frees up at most `BUDGET / WINDOW` a second, so the losses accepted from one buy to a later one
    /// are at most the budget and what time freed between them.
    function invariant_noStretchOfTimeLosesMoreThanTheBudgetAndWhatTimeFreed() public view {
        uint256 count = handler.acceptedCount();
        for (uint256 first = 0; first < count; ++first) {
            uint256 lost = 0;
            for (uint256 last = first; last < count; ++last) {
                lost += handler.losses(last);
                uint256 freed = BUDGET * (handler.times(last) - handler.times(first)) / WINDOW;
                assertLe(lost, BUDGET + freed, "losses accepted between two buys");
            }
        }
    }
}
