// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {GuardConfig} from "../../../src/lib/GuardConfig.sol";
import {CashReserve} from "../../../src/rules/CashReserve.sol";
import {FairPrice} from "../../../src/rules/FairPrice.sol";
import {SlippageBudget} from "../../../src/rules/SlippageBudget.sol";
import {StockCap} from "../../../src/rules/StockCap.sol";
import {StopLossFloor} from "../../../src/rules/StopLossFloor.sol";
import {TradeSize} from "../../../src/rules/TradeSize.sol";
import {TradeGuardTest} from "../../utils/TradeGuardTest.sol";

/// @notice Each rule runs with the configuration the owner signed: packed, stored and read back by the guard. The rules'
/// own cases are the shared vectors' (`unit/rules/`); these check the guard hands each its configuration. The account
/// starts with $1,300: $1,000 of cash, $200 of stock 0 and $100 of stock 1.
contract TradeGuardRulesTest is TradeGuardTest {
    function test_theTradeSizeConfiguredIsEnforced() public {
        configure(SESSION, only(GuardConfig.TRADE_SIZE, abi.encode(TradeSize.Config(5e6, 150e6)), GuardConfig.TRADED));
        bytes memory context = begin();
        buy(0, 151e6, 1.51e8);

        vm.expectRevert(abi.encodeWithSelector(TradeSize.OverTradeSize.selector, address(stocks[0])));
        finish(context);
    }

    function test_theCollarConfiguredIsEnforced() public {
        configure(SESSION, only(GuardConfig.FAIR_PRICE, abi.encode(FairPrice.Config(100, 50)), GuardConfig.TRADED));
        bytes memory context = begin();
        // $101.50 for $100 of stock: $1.50 lost of $101.50 traded, past 1%.
        buy(0, 101.5e6, 1e8);

        vm.expectRevert(FairPrice.UnfairPrice.selector);
        finish(context);
    }

    function test_theStockCapConfiguredIsEnforced() public {
        configure(SESSION, only(GuardConfig.STOCK_CAP, abi.encode(StockCap.Config(3000)), GuardConfig.PORTFOLIO));
        bytes memory context = begin();
        // Stock 0 goes to $400 of $1,300: past 30%.
        buy(0, 200e6, 2e8);

        vm.expectRevert(abi.encodeWithSelector(StockCap.OverStockCap.selector, address(stocks[0])));
        finish(context);
    }

    function test_theCashReserveConfiguredIsEnforced() public {
        configure(SESSION, only(GuardConfig.CASH_RESERVE, abi.encode(CashReserve.Config(1000)), GuardConfig.PORTFOLIO));
        bytes memory context = begin();
        // Cash goes to $100 of $1,300: under 10%.
        buy(2, 900e6, 9e8);

        vm.expectRevert(CashReserve.UnderCashReserve.selector);
        finish(context);
    }

    function test_eachStocksFloorIsTheOneConfiguredForIt() public {
        uint64[] memory floors = new uint64[](STOCKS);
        floors[0] = 150e8;
        floors[1] = 90e8;
        configure(
            SESSION, only(GuardConfig.STOP_LOSS_FLOOR, abi.encode(StopLossFloor.Config(floors)), GuardConfig.TRADED)
        );

        bytes memory first = begin(SESSION, approval(address(stocks[0])));
        sell(0, 1e8, 100e6);
        finish(first);

        bytes memory second = begin(SESSION, approval(address(stocks[1])));
        sell(1, 1e8, 100e6);
        vm.expectRevert(abi.encodeWithSelector(StopLossFloor.AboveFloor.selector, address(stocks[1])));
        finish(second);
    }

    function test_theSlippageLedgerIsWrittenForTheAgent() public {
        configure(SESSION, tradeRules());
        bytes memory context = begin();
        buy(0, 100.5e6, 1e8);
        finish(context);

        (uint256 used, uint256 updatedAt) = guard.slippageLedger(AGENT, multiplexer, account);
        assertEq(used, 0.5e6, "the $0.50 lost");
        assertEq(updatedAt, NOW);
    }

    function test_aTradeThatLostNothingLeavesTheLedgerAlone() public {
        configure(SESSION, tradeRules());
        bytes memory context = begin();
        buy(0, 100e6, 1e8);
        finish(context);

        (uint256 used, uint256 updatedAt) = guard.slippageLedger(AGENT, multiplexer, account);
        assertEq(used, 0);
        assertEq(updatedAt, 0);
    }

    function test_aRenewedSessionOfTheSameAgentSharesItsLedger() public {
        configure(SESSION, tradeRules());
        bytes memory context = begin();
        buy(0, 100.9e6, 1e8);
        finish(context);
        bytes32 renewal = keccak256("session, renewed");
        GuardConfig.Init memory init = tradeRules();
        init.rules[2] = GuardConfig.Rule(GuardConfig.SLIPPAGE_BUDGET, abi.encode(SlippageBudget.Config(1e6, 7 days)));
        configure(renewal, init);

        bytes memory next = begin(renewal, approval(address(usdc)));
        buy(0, 100.2e6, 1e8);

        vm.expectRevert(SlippageBudget.OverSlippageBudget.selector);
        finish(renewal, next);
    }

    function test_anotherMultiplexerKeepsItsOwnLedger() public {
        configure(SESSION, tradeRules());
        address other = makeAddr("another hook");
        vm.prank(other);
        guard.initializeWithMultiplexer(account, SESSION, abi.encode(tradeRules()));
        vm.prank(other);
        bytes memory context = guard.preCheck(SESSION, account, "");
        buy(0, 100.5e6, 1e8);
        vm.prank(other);
        guard.postCheck(SESSION, account, context);

        (uint256 used,) = guard.slippageLedger(AGENT, multiplexer, account);
        assertEq(used, 0);
    }

    function test_theFirstRuleListedThatBreaksIsTheOneReported() public {
        GuardConfig.Init memory init = tradeRules();
        (init.rules[0], init.rules[1]) = (init.rules[1], init.rules[0]);
        init.rules[1] = GuardConfig.Rule(GuardConfig.TRADE_SIZE, abi.encode(TradeSize.Config(5e6, 50e6)));
        configure(SESSION, init);
        bytes memory context = begin();
        // Over the most per trade and past the collar: fair price is listed first.
        buy(0, 102e6, 1e8);

        vm.expectRevert(FairPrice.UnfairPrice.selector);
        finish(context);
    }

    /// @dev An agent with one rule, no aggregator.
    /// @dev The rule under test, with the two every agent carries set wide open (a 100% collar, any size) unless it is
    /// one of them.
    function only(uint8 kind, bytes memory config, uint8 scope) internal view returns (GuardConfig.Init memory init) {
        init = tradeRules();
        init.scope = scope;
        bool required = kind == GuardConfig.FAIR_PRICE || kind == GuardConfig.TRADE_SIZE;
        init.rules = new GuardConfig.Rule[](required ? 2 : 3);
        init.rules[0] = GuardConfig.Rule(kind, config);
        uint256 next = 1;
        if (kind != GuardConfig.FAIR_PRICE) {
            init.rules[next++] = GuardConfig.Rule(GuardConfig.FAIR_PRICE, abi.encode(FairPrice.Config(10_000, 10_000)));
        }
        if (kind != GuardConfig.TRADE_SIZE) {
            init.rules[next] =
                GuardConfig.Rule(GuardConfig.TRADE_SIZE, abi.encode(TradeSize.Config(0, type(uint64).max)));
        }
        init.opaqueSpenders = new address[](0);
    }
}
