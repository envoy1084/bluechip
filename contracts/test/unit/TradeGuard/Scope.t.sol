// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {TokenReads} from "../../../src/lib/TokenReads.sol";
import {TradeGuardTest} from "../../utils/TradeGuardTest.sol";

/// @notice What each scope reads. The traded scope reads only the stocks the agent trades, and Chainlink only for those
/// that moved; the portfolio scope reads every valued stock and Chainlink for every one held. A stand-in that refuses
/// to be read shows what was read.
contract TradeGuardScopeTest is TradeGuardTest {
    function test_theTradedScopeNeverReadsAStockTheAgentOnlyValues() public {
        configure(SESSION, tradeRules());
        stocks[3].setUnreadable(true);

        bytes memory context = begin();
        buy(0, 100e6, 1e8);
        finish(context);
    }

    function test_thePortfolioScopeReadsEveryValuedStock() public {
        configure(SESSION, portfolio());
        stocks[3].setUnreadable(true);

        vm.expectRevert(abi.encodeWithSelector(TokenReads.ReadFailed.selector, address(stocks[3])));
        begin();
    }

    function test_theTradedScopeReadsNoPriceOfAHeldStockThatDidntMove() public {
        configure(SESSION, tradeRules());
        feeds[1].setUnreadable(true);

        bytes memory context = begin();
        buy(0, 100e6, 1e8);
        finish(context);
    }

    function test_thePortfolioScopeReadsThePriceOfEveryHeldStock() public {
        configure(SESSION, portfolio());
        feeds[1].setUnreadable(true);
        bytes memory context = begin();
        buy(0, 100e6, 1e8);

        vm.expectRevert(abi.encodeWithSelector(TokenReads.ReadFailed.selector, address(feeds[1])));
        finish(context);
    }

    function test_neitherScopeReadsThePriceOfAStockNeverHeld() public {
        configure(SESSION, portfolio());
        feeds[2].setUnreadable(true);

        bytes memory context = begin();
        buy(0, 100e6, 1e8);
        finish(context);
    }
}
