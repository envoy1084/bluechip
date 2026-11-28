// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {UserOpCalls} from "namera/policies/lib/UserOpCalls.sol";

import {GuardConfig} from "../../src/lib/GuardConfig.sol";
import {GuardRunner} from "../utils/GuardRunner.sol";
import {TestRouter} from "../utils/StandIns.sol";
import {TradeCalls} from "../utils/TradeCalls.sol";
import {TradeGuardTest} from "../utils/TradeGuardTest.sol";

/// @notice `TradeGuard`'s gas per agent kind on the stand-ins: its `preCheck` and `postCheck` around a $100 buy of
/// stock 0, from cold storage as an operation pays them (`--isolate`), each agent's slippage ledger written once first.
/// A regression guard of the guard's code, recorded in `snapshots/TradeGuardGasTest.json`; what it costs on Base's real
/// stocks and feeds is the fork tests' (`snapshots/TradeGuardForkTest.json`).
contract TradeGuardGasTest is TradeGuardTest {
    GuardRunner internal runner;
    TestRouter internal swapRouter;

    function setUp() public override {
        // The runner is the account: it makes the operation's calls and calls the guard as `SessionHook` would.
        runner = GuardRunner(account);
        deployCodeTo("GuardRunner.sol:GuardRunner", account);
        super.setUp();
        swapRouter = new TestRouter();
        swapRouter.setRate(address(usdc), address(stocks[0]), 1e8, 100e6);
    }

    function test_aTradersBuy() public {
        measureBuy("traderBuy", tradeRules());
    }

    function test_aStockPickersBuy() public {
        measureBuy("stockPickerBuy", portfolio());
    }

    function test_enablingAStockPicker() public {
        vm.snapshotValue("enableStockPicker", runner.configure(guard, SESSION, abi.encode(portfolio())));
    }

    function measureBuy(string memory name, GuardConfig.Init memory init) internal {
        runner.configure(guard, SESSION, abi.encode(init));
        runner.run(guard, SESSION, buyStock0(10e6));

        GuardRunner.Gas memory gas = runner.run(guard, SESSION, buyStock0(100e6));

        vm.snapshotValue(name, gas.pre + gas.post);
    }

    function buyStock0(uint256 cost) internal view returns (UserOpCalls.Call[] memory) {
        return TradeCalls.pair(
            TradeCalls.approve(address(usdc), address(swapRouter), cost),
            TradeCalls.exactInputSingle(address(swapRouter), address(usdc), address(stocks[0]), 10, account, cost, 1)
        );
    }
}
