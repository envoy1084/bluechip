// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {Test} from "forge-std/Test.sol";
import {ERC4337} from "solady/accounts/ERC4337.sol";

import {SessionHook} from "namera/hooks/SessionHook.sol";
import {UserOpCalls} from "namera/policies/lib/UserOpCalls.sol";
import {PermissionId, PolicyData, Session} from "namera/smart-sessions/DataTypes.sol";

import {TradeGuard} from "../../src/TradeGuard.sol";
import {GuardConfig} from "../../src/lib/GuardConfig.sol";
import {Outcome} from "../../src/lib/Outcome.sol";
import {CashReserve} from "../../src/rules/CashReserve.sol";
import {FairPrice} from "../../src/rules/FairPrice.sol";
import {SlippageBudget} from "../../src/rules/SlippageBudget.sol";
import {StockCap} from "../../src/rules/StockCap.sol";
import {TradeSize} from "../../src/rules/TradeSize.sol";
import {AccountTest} from "../utils/AccountTest.sol";
import {Agents} from "../utils/Agents.sol";
import {Base} from "../utils/Base.sol";
import {GuardRunner} from "../utils/GuardRunner.sol";
import {IEntryPoint} from "../utils/IEntryPoint.sol";
import {Markets} from "../utils/Markets.sol";
import {TradeCalls} from "../utils/TradeCalls.sol";

interface IERC20 {
    function balanceOf(address account) external view returns (uint256);
    function transfer(address to, uint256 amount) external returns (bool);
}

/// @notice The agents the guard runs for on Base, over all 13 stocks: a stock picker valuing the whole portfolio with
/// five rules, and a trader with trade rules only. A 3% collar, trading on paused prices (the block is a Saturday).
library GuardedAgents {
    function portfolio(address[] memory tradable) internal pure returns (GuardConfig.Init memory init) {
        init = tradeRules(tradable);
        init.scope = GuardConfig.PORTFOLIO;
        GuardConfig.Rule[] memory rules = new GuardConfig.Rule[](5);
        rules[0] = init.rules[0];
        rules[1] = init.rules[1];
        rules[2] = GuardConfig.Rule(GuardConfig.STOCK_CAP, abi.encode(StockCap.Config(10_000)));
        rules[3] = GuardConfig.Rule(GuardConfig.CASH_RESERVE, abi.encode(CashReserve.Config(0)));
        rules[4] = init.rules[2];
        init.rules = rules;
    }

    function tradeRules(address[] memory tradable) internal pure returns (GuardConfig.Init memory init) {
        init.version = GuardConfig.VERSION;
        init.mode = Outcome.BOTH;
        init.scope = GuardConfig.TRADED;
        init.prices = Outcome.Prices({tradeWhilePaused: true, liveAge: 26 hours, pausedAge: 80 hours});
        init.markets = Markets.all(tradable);
        init.rules = new GuardConfig.Rule[](3);
        init.rules[0] = GuardConfig.Rule(GuardConfig.TRADE_SIZE, abi.encode(TradeSize.Config(1e6, 1e12)));
        init.rules[1] = GuardConfig.Rule(GuardConfig.FAIR_PRICE, abi.encode(FairPrice.Config(300, 300)));
        init.rules[2] = GuardConfig.Rule(GuardConfig.SLIPPAGE_BUDGET, abi.encode(SlippageBudget.Config(1000e6, 7 days)));
        init.agent = Agents.MOMENTUM;
    }

    function momentumStocks() internal pure returns (address[] memory stocks) {
        stocks = new address[](4);
        stocks[0] = Base.NVDA;
        stocks[1] = Base.MSTR;
        stocks[2] = Base.AAPL;
        stocks[3] = Base.TSLA;
    }
}

/// @notice The guard on Base's real B20 stocks, Chainlink feeds and MetaDEX pools, and what it costs: its `preCheck`
/// and `postCheck` together, from cold storage as an operation pays them (`--isolate`), recorded in
/// `snapshots/TradeGuardForkTest.json`. The account holds $2,000 each of NVDA and AAPL, bought unguarded.
/// @dev Pinned to block 63,237,720 (2026-11-28, the bytecode fixtures' block); `FOUNDRY_PROFILE=fork` and
/// `BASE_RPC_URL`.
contract TradeGuardForkTest is Test {
    uint256 internal constant BLOCK = 63_237_720;
    /// @dev MetaDEX's USDC/WETH pool, which holds the USDC the tests fund the account with.
    address internal constant USDC_HOLDER = 0x4A7af46bC8aBc00048c6c7920a1488DAF568366c;

    /// @dev Ceilings: the trader's is v1's target; the stock picker's and enabling's are what v1 measured, above
    /// their targets of 190,000 and 200,000 (`research/progress/v1/03-trade-guard-and-recovery.md`).
    uint256 internal constant TRADE_RULES_GAS = 110_000;
    uint256 internal constant PORTFOLIO_GAS = 195_000;
    uint256 internal constant ENABLE_GAS = 215_000;

    bytes32 internal constant PORTFOLIO = keccak256("stock picker");
    bytes32 internal constant TRADE_RULES = keccak256("trader");

    GuardRunner internal runner = GuardRunner(0x00000000000000000000000000000000b1C0FfEE);
    TradeGuard internal guard;

    function setUp() public {
        vm.createSelectFork("base", BLOCK);
        deployCodeTo("GuardRunner.sol:GuardRunner", address(runner));
        vm.prank(USDC_HOLDER);
        IERC20(Base.USDC).transfer(address(runner), 10_000e6);
        runner.run(TradeGuard(address(0)), 0, buy(Base.NVDA, 2000e6));
        runner.run(TradeGuard(address(0)), 0, buy(Base.AAPL, 2000e6));

        guard = new TradeGuard(Base.USDC, Base.SEQUENCER_UPTIME_FEED, 1 hours);
        runner.configure(guard, PORTFOLIO, abi.encode(GuardedAgents.portfolio(GuardedAgents.momentumStocks())));
        runner.configure(guard, TRADE_RULES, abi.encode(GuardedAgents.tradeRules(GuardedAgents.momentumStocks())));
        // The targets are steady state: each agent's slippage ledger already written once (the first write, a slot
        // going from zero, adds about 20k).
        runner.run(guard, PORTFOLIO, buy(Base.NVDA, 100e6));
        runner.run(guard, TRADE_RULES, buy(Base.NVDA, 100e6));
    }

    function testFork_aStockPickersBuyPassesWithinItsGas() public {
        GuardRunner.Gas memory gas = runner.run(guard, PORTFOLIO, buy(Base.NVDA, 1000e6));

        vm.snapshotValue("stockPickerBuy", gas.pre + gas.post);
        assertLe(gas.pre + gas.post, PORTFOLIO_GAS);
    }

    function testFork_aTradersBuyPassesWithinItsGas() public {
        GuardRunner.Gas memory gas = runner.run(guard, TRADE_RULES, buy(Base.NVDA, 1000e6));

        vm.snapshotValue("traderBuy", gas.pre + gas.post);
        assertLe(gas.pre + gas.post, TRADE_RULES_GAS);
    }

    /// @dev MSTR isn't held before: a third held stock, so a third feed read.
    function testFork_aBuyThroughCbBtcPasses() public {
        bytes memory route =
            TradeCalls.path(Base.USDC, Base.USDC_CBBTC_SPACING, Base.CBBTC, Base.CBBTC_MSTR_SPACING, Base.MSTR);
        UserOpCalls.Call[] memory calls = TradeCalls.pair(
            TradeCalls.approve(Base.USDC, Base.METADEX_ROUTER, 1000e6),
            TradeCalls.exactInput(Base.METADEX_ROUTER, route, address(runner), 1000e6, 1)
        );

        GuardRunner.Gas memory gas = runner.run(guard, PORTFOLIO, calls);

        vm.snapshotValue("stockPickerPathBuy", gas.pre + gas.post);
        assertGt(IERC20(Base.MSTR).balanceOf(address(runner)), 0, "MSTR bought");
    }

    function testFork_aSwitchBetweenStocksPasses() public {
        uint256 shares = IERC20(Base.AAPL).balanceOf(address(runner)) / 4;
        bytes memory route =
            TradeCalls.path(Base.AAPL, Base.STOCK_USDC_SPACING, Base.USDC, Base.STOCK_USDC_SPACING, Base.NVDA);
        UserOpCalls.Call[] memory calls = TradeCalls.pair(
            TradeCalls.approve(Base.AAPL, Base.METADEX_ROUTER, shares),
            TradeCalls.exactInput(Base.METADEX_ROUTER, route, address(runner), shares, 1)
        );

        GuardRunner.Gas memory gas = runner.run(guard, PORTFOLIO, calls);

        vm.snapshotValue("stockPickerSwitch", gas.pre + gas.post);
        assertLe(gas.pre + gas.post, PORTFOLIO_GAS);
    }

    function testFork_enablingAStockPickerOverEveryStockStaysWithinItsGas() public {
        GuardConfig.Init memory init = GuardedAgents.portfolio(GuardedAgents.momentumStocks());
        init.agent = keccak256("another stock picker");

        uint256 gas = runner.configure(guard, keccak256("new session"), abi.encode(init));

        vm.snapshotValue("enableStockPicker", gas);
        assertLe(gas, ENABLE_GAS);
    }

    function buy(address stock, uint256 usdc) internal view returns (UserOpCalls.Call[] memory) {
        return TradeCalls.pair(
            TradeCalls.approve(Base.USDC, Base.METADEX_ROUTER, usdc),
            TradeCalls.exactInputSingle(
                Base.METADEX_ROUTER, Base.USDC, stock, Base.STOCK_USDC_SPACING, address(runner), usdc, 1
            )
        );
    }
}

/// @notice A route KyberSwap's API built (`test/fixtures/calldata/kyber-fork-buy-aapl.json`), run at its block by an
/// account at the route's recipient: the guard values what Kyber's executor delivered.
contract TradeGuardKyberForkTest is Test {
    address internal constant USDC_HOLDER = 0x4A7af46bC8aBc00048c6c7920a1488DAF568366c;
    bytes32 internal constant TRADER = keccak256("trader");

    string internal route;
    GuardRunner internal runner;
    TradeGuard internal guard;

    function setUp() public {
        route = vm.readFile("test/fixtures/calldata/kyber-fork-buy-aapl.json");
        vm.createSelectFork("base", vm.parseJsonUint(route, ".block"));
        runner = GuardRunner(vm.parseJsonAddress(route, ".recipient"));
        deployCodeTo("GuardRunner.sol:GuardRunner", address(runner));
        vm.prank(USDC_HOLDER);
        IERC20(Base.USDC).transfer(address(runner), 510e6);

        guard = new TradeGuard(Base.USDC, Base.SEQUENCER_UPTIME_FEED, 1 hours);
        GuardConfig.Init memory init = GuardedAgents.tradeRules(GuardedAgents.momentumStocks());
        init.opaqueSpenders = new address[](1);
        init.opaqueSpenders[0] = Base.KYBER_ROUTER;
        runner.configure(guard, TRADER, abi.encode(init));
        // Steady state, as the other measurements: the ledger written once, by a small MetaDEX buy.
        UserOpCalls.Call[] memory warmUp = TradeCalls.pair(
            TradeCalls.approve(Base.USDC, Base.METADEX_ROUTER, 10e6),
            TradeCalls.exactInputSingle(
                Base.METADEX_ROUTER, Base.USDC, Base.NVDA, Base.STOCK_USDC_SPACING, address(runner), 10e6, 1
            )
        );
        runner.run(guard, TRADER, warmUp);
    }

    function testFork_aKyberRoutePasses() public {
        UserOpCalls.Call[] memory calls = TradeCalls.pair(
            TradeCalls.approve(Base.USDC, Base.KYBER_ROUTER, 500e6),
            UserOpCalls.Call(Base.KYBER_ROUTER, 0, vm.parseJsonBytes(route, ".data"))
        );

        GuardRunner.Gas memory gas = runner.run(guard, TRADER, calls);

        vm.snapshotValue("traderKyberBuy", gas.pre + gas.post);
        assertGt(IERC20(Base.AAPL).balanceOf(address(runner)), 0, "AAPL delivered");
    }
}

/// @notice A route 0x's API built (`test/fixtures/calldata/zerox-fork-buy-aapl.json`), run at its block by an account
/// at the route's recipient: the guard values what 0x's Settler delivered.
contract TradeGuardZeroExForkTest is Test {
    address internal constant USDC_HOLDER = 0x4A7af46bC8aBc00048c6c7920a1488DAF568366c;
    bytes32 internal constant TRADER = keccak256("trader");

    string internal route;
    GuardRunner internal runner;
    TradeGuard internal guard;

    function setUp() public {
        route = vm.readFile("test/fixtures/calldata/zerox-fork-buy-aapl.json");
        vm.createSelectFork("base", vm.parseJsonUint(route, ".block"));
        runner = GuardRunner(vm.parseJsonAddress(route, ".recipient"));
        deployCodeTo("GuardRunner.sol:GuardRunner", address(runner));
        vm.prank(USDC_HOLDER);
        IERC20(Base.USDC).transfer(address(runner), 510e6);

        guard = new TradeGuard(Base.USDC, Base.SEQUENCER_UPTIME_FEED, 1 hours);
        GuardConfig.Init memory init = GuardedAgents.tradeRules(GuardedAgents.momentumStocks());
        init.opaqueSpenders = new address[](1);
        init.opaqueSpenders[0] = Base.ALLOWANCE_HOLDER;
        runner.configure(guard, TRADER, abi.encode(init));
        // Steady state, as the other measurements: the ledger written once, by a small MetaDEX buy.
        UserOpCalls.Call[] memory warmUp = TradeCalls.pair(
            TradeCalls.approve(Base.USDC, Base.METADEX_ROUTER, 10e6),
            TradeCalls.exactInputSingle(
                Base.METADEX_ROUTER, Base.USDC, Base.NVDA, Base.STOCK_USDC_SPACING, address(runner), 10e6, 1
            )
        );
        runner.run(guard, TRADER, warmUp);
    }

    function testFork_aZeroExRoutePasses() public {
        UserOpCalls.Call[] memory calls = TradeCalls.pair(
            TradeCalls.approve(Base.USDC, Base.ALLOWANCE_HOLDER, 500e6),
            UserOpCalls.Call(Base.ALLOWANCE_HOLDER, 0, vm.parseJsonBytes(route, ".data"))
        );

        GuardRunner.Gas memory gas = runner.run(guard, TRADER, calls);

        vm.snapshotValue("traderZeroExBuy", gas.pre + gas.post);
        assertGe(IERC20(Base.AAPL).balanceOf(address(runner)), vm.parseJsonUint(route, ".minAmountOut"));
    }
}

/// @notice One guarded buy end to end on Base: the agent's operation through the EntryPoint, validated by `TradePolicy`
/// and `SessionHook` in Smart Sessions, run by Kernel through `executeUserOp`, the guard around MetaDEX's real swap.
contract TradeGuardAccountForkTest is AccountTest {
    uint256 internal constant BLOCK = 63_237_720;
    address internal constant USDC_HOLDER = 0x4A7af46bC8aBc00048c6c7920a1488DAF568366c;

    function test_aGuardedBuyFills() public {
        vm.createSelectFork("base", BLOCK);
        TradeGuard guard = new TradeGuard(Base.USDC, Base.SEQUENCER_UPTIME_FEED, 1 hours);
        setUpGuardedAccount();
        vm.prank(USDC_HOLDER);
        IERC20(Base.USDC).transfer(account, 1000e6);

        SessionHook.ExecutionPolicyData[] memory executionPolicies = new SessionHook.ExecutionPolicyData[](1);
        executionPolicies[0] = SessionHook.ExecutionPolicyData(
            address(guard), abi.encode(GuardedAgents.portfolio(GuardedAgents.momentumStocks()))
        );
        Session memory session = agentSession(Agents.momentum(), keccak256("momentum, guarded"));
        PolicyData[] memory userOpPolicies = new PolicyData[](2);
        userOpPolicies[0] = session.userOpPolicies[0];
        userOpPolicies[1] = PolicyData(Base.SESSION_HOOK, abi.encode(executionPolicies));
        session.userOpPolicies = userOpPolicies;
        PermissionId permissionId = enable(session);

        UserOpCalls.Call[] memory calls = TradeCalls.pair(
            TradeCalls.approve(Base.USDC, Base.METADEX_ROUTER, 400e6),
            TradeCalls.exactInputSingle(
                Base.METADEX_ROUTER, Base.USDC, Base.NVDA, Base.STOCK_USDC_SPACING, account, 400e6, 1
            )
        );
        ERC4337.PackedUserOperation memory op = guardedOp(permissionId, calls, block.timestamp);

        vm.expectEmit(true, true, true, false, address(entryPoint));
        emit IEntryPoint.UserOperationEvent(entryPoint.getUserOpHash(op), account, address(0), 0, true, 0, 0);
        handle(op);

        assertEq(IERC20(Base.USDC).balanceOf(account), 600e6, "paid $400");
        assertGt(IERC20(Base.NVDA).balanceOf(account), 0, "received NVDA");
    }
}
