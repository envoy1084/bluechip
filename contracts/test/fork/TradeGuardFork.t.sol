// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {Test} from "forge-std/Test.sol";
import {ERC4337} from "solady/accounts/ERC4337.sol";

import {UserOpCalls} from "namera/policies/lib/UserOpCalls.sol";
import {PermissionId} from "namera/smart-sessions/DataTypes.sol";

import {AgentConfigs} from "../../src/core/AgentConfigs.sol";
import {Catalogs} from "../../src/core/Catalogs.sol";
import {Pricing} from "../../src/core/Pricing.sol";
import {TradeGuard} from "../../src/core/TradeGuard.sol";
import {AgentConfig} from "../../src/core/libraries/AgentConfig.sol";
import {StandardRules} from "../../src/rules/StandardRules.sol";
import {KyberVenue} from "../../src/venues/KyberVenue.sol";
import {SlipstreamVenue} from "../../src/venues/SlipstreamVenue.sol";
import {ZeroExVenue} from "../../src/venues/ZeroExVenue.sol";
import {AccountTest} from "../utils/AccountTest.sol";
import {Agents} from "../utils/Agents.sol";
import {Base} from "../utils/Base.sol";
import {BaseStocks} from "../utils/BaseStocks.sol";
import {GuardRunner} from "../utils/GuardRunner.sol";
import {IEntryPoint} from "../utils/IEntryPoint.sol";
import {TradeCalls} from "../utils/TradeCalls.sol";

interface IERC20 {
    function balanceOf(address account) external view returns (uint256);
    function allowance(address owner, address spender) external view returns (uint256);
    function transfer(address to, uint256 amount) external returns (bool);
}

/// @notice The guard and a catalog of Base's 13 stocks, deployed on a fork: what the fork tests share.
abstract contract BaseForkTest is Test {
    /// @dev 2026-11-28, the bytecode fixtures' block: a Saturday.
    uint256 internal constant BLOCK = 63_237_720;
    /// @dev MetaDEX's USDC/WETH pool, which holds the USDC the tests fund accounts with.
    address internal constant USDC_HOLDER = 0x4A7af46bC8aBc00048c6c7920a1488DAF568366c;

    TradeGuard internal guard;
    StandardRules internal rules;
    address internal catalog;

    /// @dev `hook` is the runner, which runs the guard's checks after the calls itself.
    function setUpGuard(address hook) internal {
        Catalogs catalogs = new Catalogs();
        guard = new TradeGuard(new AgentConfigs(catalogs), new Pricing(), hook);
        rules = new StandardRules();
        Agents.Adapters memory adapters =
            Agents.Adapters(address(new SlipstreamVenue()), address(new KyberVenue()), address(new ZeroExVenue()));
        catalog = catalogs.publish(abi.encode(BaseStocks.catalog(adapters, Base.SETTLER)));
    }

    function fund(address account, uint256 usdc) internal {
        vm.prank(USDC_HOLDER);
        IERC20(Base.USDC).transfer(account, usdc);
    }

    function buyCalls(address account, address stock, uint256 usdc) internal pure returns (UserOpCalls.Call[] memory) {
        return TradeCalls.pair(
            TradeCalls.approve(Base.USDC, Base.METADEX_ROUTER, usdc),
            TradeCalls.exactInputSingle(
                Base.METADEX_ROUTER, Base.USDC, stock, Base.STOCK_USDC_SPACING, account, usdc, 1
            )
        );
    }
}

/// @notice The guard on Base's real B20 stocks, Chainlink feeds and MetaDEX pools, and what it costs: its `preCheck`
/// and `postCheck` together, from cold storage as an operation pays them (`--isolate`), recorded in
/// `snapshots/TradeGuardForkTest.json`. The account holds $2,000 each of NVDA and AAPL, bought unguarded; each agent
/// traded once before, so its ledgers are written.
/// @dev `FOUNDRY_PROFILE=fork` and `BASE_RPC_URL`.
contract TradeGuardForkTest is BaseForkTest {
    bytes32 internal constant STOCK_PICKER = keccak256("stock picker");
    bytes32 internal constant TRADER = keccak256("trader");

    GuardRunner internal runner = GuardRunner(0x00000000000000000000000000000000b1C0FfEE);

    function setUp() public {
        vm.createSelectFork("base", BLOCK);
        deployCodeTo("GuardRunner.sol:GuardRunner", address(runner));
        fund(address(runner), 10_000e6);
        runner.run(TradeGuard(address(0)), 0, buyCalls(address(runner), Base.NVDA, 2000e6));
        runner.run(TradeGuard(address(0)), 0, buyCalls(address(runner), Base.AAPL, 2000e6));

        setUpGuard(address(runner));
        runner.configure(guard, STOCK_PICKER, abi.encode(stockPicker()));
        runner.configure(guard, TRADER, abi.encode(trader()));
        runner.run(guard, STOCK_PICKER, buyCalls(address(runner), Base.NVDA, 100e6));
        runner.run(guard, TRADER, buyCalls(address(runner), Base.NVDA, 100e6));
    }

    function testFork_aStockPickersBuyPasses() public {
        GuardRunner.Gas memory gas = runner.run(guard, STOCK_PICKER, buyCalls(address(runner), Base.NVDA, 1000e6));
        vm.snapshotValue("stockPickerBuy", gas.pre + gas.post);
    }

    function testFork_aTradersBuyPasses() public {
        GuardRunner.Gas memory gas = runner.run(guard, TRADER, buyCalls(address(runner), Base.NVDA, 1000e6));
        vm.snapshotValue("traderBuy", gas.pre + gas.post);
    }

    /// @dev MSTR isn't held before: a third held stock, so a third feed read.
    function testFork_aBuyThroughCbBtcPasses() public {
        bytes memory route =
            TradeCalls.path(Base.USDC, Base.USDC_CBBTC_SPACING, Base.CBBTC, Base.CBBTC_MSTR_SPACING, Base.MSTR);
        UserOpCalls.Call[] memory calls = TradeCalls.pair(
            TradeCalls.approve(Base.USDC, Base.METADEX_ROUTER, 1000e6),
            TradeCalls.exactInput(Base.METADEX_ROUTER, route, address(runner), 1000e6, 1)
        );

        GuardRunner.Gas memory gas = runner.run(guard, STOCK_PICKER, calls);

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

        GuardRunner.Gas memory gas = runner.run(guard, STOCK_PICKER, calls);

        vm.snapshotValue("stockPickerSwitch", gas.pre + gas.post);
    }

    function testFork_enablingAStockPickerOverEveryStock() public {
        AgentConfig.Init memory init = stockPicker();
        init.agent = keccak256("another stock picker");
        bytes memory initData = abi.encode(init);

        uint256 validation = runner.configure(guard, keccak256("new session"), initData);
        uint256 execution = runner.configure(guard, keccak256("new session, execution"), initData);

        vm.snapshotValue("enableStockPicker", validation);
        vm.snapshotValue("enableStockPickerBothSlots", validation + execution);
    }

    function stockPicker() internal view returns (AgentConfig.Init memory) {
        return BaseStocks.stockPicker(catalog, address(rules), address(runner));
    }

    function trader() internal view returns (AgentConfig.Init memory) {
        return BaseStocks.trader(catalog, address(rules), address(runner));
    }
}

/// @notice A route an aggregator's API built (`test/fixtures/calldata/`), run at its block by an account at the
/// route's recipient: the guard values what the aggregator delivered.
abstract contract AggregatorForkTest is BaseForkTest {
    bytes32 internal constant TRADER = keccak256("trader");

    string internal route;
    GuardRunner internal runner;

    function setUpRoute(string memory fixture) internal {
        route = vm.readFile(fixture);
        vm.createSelectFork("base", vm.parseJsonUint(route, ".block"));
        runner = GuardRunner(vm.parseJsonAddress(route, ".recipient"));
        deployCodeTo("GuardRunner.sol:GuardRunner", address(runner));
        fund(address(runner), 510e6);

        setUpGuard(address(runner));
        runner.configure(guard, TRADER, abi.encode(BaseStocks.trader(catalog, address(rules), address(runner))));
        // Steady state, as the other measurements: the ledgers written once, by a small MetaDEX buy at a small loss.
        runner.run(guard, TRADER, buyCalls(address(runner), Base.NVDA, 10e6));
    }
}

contract TradeGuardKyberForkTest is AggregatorForkTest {
    function setUp() public {
        setUpRoute("test/fixtures/calldata/kyber-fork-buy-aapl.json");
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

contract TradeGuardZeroExForkTest is AggregatorForkTest {
    function setUp() public {
        setUpRoute("test/fixtures/calldata/zerox-fork-buy-aapl.json");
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

/// @notice Agents' operations end to end on Base: through the EntryPoint, validated by `TradeGuard` (and, guarded,
/// `SessionHook`) in Smart Sessions, run by Kernel, filled by MetaDEX's real pools and the B20 stocks.
contract TradeGuardAccountForkTest is AccountTest {
    uint256 internal constant BLOCK = 63_237_720;
    address internal constant USDC_HOLDER = 0x4A7af46bC8aBc00048c6c7920a1488DAF568366c;

    function setUp() public {
        vm.createSelectFork("base", BLOCK);
    }

    function testFork_aGuardedBuyFills() public {
        PermissionId permissionId = start(true);

        ERC4337.PackedUserOperation memory op =
            guardedOp(permissionId, buyCalls(account, Base.NVDA, 400e6), block.timestamp);
        vm.expectEmit(true, true, true, false, address(entryPoint));
        emit IEntryPoint.UserOperationEvent(entryPoint.getUserOpHash(op), account, address(0), 0, true, 0, 0);
        handle(op);

        assertEq(IERC20(Base.USDC).balanceOf(account), 1600e6, "paid $400");
        assertGt(IERC20(Base.NVDA).balanceOf(account), 0, "received NVDA");
    }

    function testFork_aSinglePoolBuyFills() public {
        PermissionId permissionId = start(true);
        handle(guardedOp(permissionId, buyCalls(account, Base.NVDA, 400e6), block.timestamp));

        assertEq(IERC20(Base.USDC).balanceOf(account), 1600e6, "paid $400");
        assertGt(IERC20(Base.NVDA).balanceOf(account), 0, "received NVDAc");
        assertEq(IERC20(Base.USDC).allowance(account, Base.METADEX_ROUTER), 0, "no allowance left");
    }

    function testFork_aBuyThroughCbBtcFills() public {
        PermissionId permissionId = start(true);
        bytes memory route =
            TradeCalls.path(Base.USDC, Base.USDC_CBBTC_SPACING, Base.CBBTC, Base.CBBTC_MSTR_SPACING, Base.MSTR);
        UserOpCalls.Call[] memory calls = TradeCalls.pair(
            TradeCalls.approve(Base.USDC, Base.METADEX_ROUTER, 450e6),
            TradeCalls.exactInput(Base.METADEX_ROUTER, route, account, 450e6, 1)
        );

        handle(guardedOp(permissionId, calls, block.timestamp));

        assertEq(IERC20(Base.USDC).balanceOf(account), 1550e6);
        assertGt(IERC20(Base.MSTR).balanceOf(account), 0);
        assertEq(IERC20(Base.CBBTC).balanceOf(account), 0, "cbBTC only passed through");
    }

    function testFork_aSwitchThroughUsdcFills() public {
        PermissionId permissionId = start(true);
        handle(guardedOp(permissionId, buyCalls(account, Base.AAPL, 500e6), block.timestamp));
        uint256 aapl = IERC20(Base.AAPL).balanceOf(account);
        bytes memory route =
            TradeCalls.path(Base.AAPL, Base.STOCK_USDC_SPACING, Base.USDC, Base.STOCK_USDC_SPACING, Base.NVDA);
        UserOpCalls.Call[] memory calls = TradeCalls.pair(
            TradeCalls.approve(Base.AAPL, Base.METADEX_ROUTER, aapl),
            TradeCalls.exactInput(Base.METADEX_ROUTER, route, account, aapl, 1)
        );

        handle(guardedOp(permissionId, calls, block.timestamp));

        assertEq(IERC20(Base.AAPL).balanceOf(account), 0, "all of the AAPLc switched");
        assertGt(IERC20(Base.NVDA).balanceOf(account), 0);
        assertEq(IERC20(Base.USDC).balanceOf(account), 1500e6, "USDC only passed through");
    }

    /// @dev The account (guarded or not), $2,000 of USDC and Momentum's session over every Base stock.
    function start(bool guarded) internal returns (PermissionId) {
        if (guarded) setUpGuardedAccount();
        else setUpAccount();
        address catalog = publish(
            BaseStocks.catalog(Agents.Adapters(address(slipstream), address(kyber), address(zeroEx)), Base.SETTLER)
        );
        vm.prank(USDC_HOLDER);
        IERC20(Base.USDC).transfer(account, 2000e6);
        AgentConfig.Init memory init = BaseStocks.trader(catalog, address(rules), Base.SESSION_HOOK);
        return enable(agentSession(init, keccak256("momentum"), guarded));
    }

    function buyCalls(address to, address stock, uint256 usdc) internal pure returns (UserOpCalls.Call[] memory) {
        return TradeCalls.pair(
            TradeCalls.approve(Base.USDC, Base.METADEX_ROUTER, usdc),
            TradeCalls.exactInputSingle(Base.METADEX_ROUTER, Base.USDC, stock, Base.STOCK_USDC_SPACING, to, usdc, 1)
        );
    }
}
