// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {UserOpCalls} from "namera/policies/lib/UserOpCalls.sol";
import {PermissionId} from "namera/smart-sessions/DataTypes.sol";

import {AccountTest} from "../utils/AccountTest.sol";
import {Agents} from "../utils/Agents.sol";
import {Base} from "../utils/Base.sol";
import {TradeCalls} from "../utils/TradeCalls.sol";

interface IERC20 {
    function balanceOf(address account) external view returns (uint256);
    function allowance(address owner, address spender) external view returns (uint256);
    function transfer(address to, uint256 amount) external returns (bool);
}

/// @notice Real trades on Base: the agent's operations validated by `TradePolicy` through Base's EntryPoint, Kernel and
/// Smart Sessions, and executed by Aerodrome's MetaDEX router against its real pools and the B20 stock tokens.
/// @dev Pinned to block 63,237,720 (2026-11-28, the bytecode fixtures' block); `FOUNDRY_PROFILE=fork` (Base's hardfork,
/// for the B20 precompiles) and `BASE_RPC_URL`.
contract TradePolicyForkTest is AccountTest {
    uint256 internal constant BLOCK = 63_237_720;
    /// @dev MetaDEX's USDC/WETH pool, which holds the USDC the tests fund the account with.
    address internal constant USDC_HOLDER = 0x4A7af46bC8aBc00048c6c7920a1488DAF568366c;

    PermissionId internal permissionId;

    function setUp() public {
        vm.createSelectFork("base", BLOCK);
        setUpAccount();
        permissionId = enable(agentSession(Agents.momentum(), keccak256("momentum")));
        vm.prank(USDC_HOLDER);
        IERC20(Base.USDC).transfer(account, 2000e6);
    }

    function testFork_aSinglePoolBuyFills() public {
        handle(agentOp(permissionId, buy(Base.NVDA, 400e6), block.timestamp));

        assertEq(IERC20(Base.USDC).balanceOf(account), 1600e6, "paid $400");
        assertGt(IERC20(Base.NVDA).balanceOf(account), 0, "received NVDAc");
    }

    function testFork_aBuyThroughCbBtcFills() public {
        bytes memory route =
            TradeCalls.path(Base.USDC, Base.USDC_CBBTC_SPACING, Base.CBBTC, Base.CBBTC_MSTR_SPACING, Base.MSTR);
        UserOpCalls.Call[] memory calls = TradeCalls.pair(
            TradeCalls.approve(Base.USDC, Base.METADEX_ROUTER, 450e6),
            TradeCalls.exactInput(Base.METADEX_ROUTER, route, account, 450e6, 1)
        );

        handle(agentOp(permissionId, calls, block.timestamp));

        assertEq(IERC20(Base.USDC).balanceOf(account), 1550e6);
        assertGt(IERC20(Base.MSTR).balanceOf(account), 0);
        assertEq(IERC20(Base.CBBTC).balanceOf(account), 0, "cbBTC only passed through");
    }

    function testFork_aSwitchThroughUsdcFills() public {
        handle(agentOp(permissionId, buy(Base.AAPL, 500e6), block.timestamp));
        uint256 aapl = IERC20(Base.AAPL).balanceOf(account);
        bytes memory route =
            TradeCalls.path(Base.AAPL, Base.STOCK_USDC_SPACING, Base.USDC, Base.STOCK_USDC_SPACING, Base.NVDA);
        UserOpCalls.Call[] memory calls = TradeCalls.pair(
            TradeCalls.approve(Base.AAPL, Base.METADEX_ROUTER, aapl),
            TradeCalls.exactInput(Base.METADEX_ROUTER, route, account, aapl, 1)
        );

        handle(agentOp(permissionId, calls, block.timestamp));

        assertEq(IERC20(Base.AAPL).balanceOf(account), 0, "all of the AAPLc switched");
        assertGt(IERC20(Base.NVDA).balanceOf(account), 0);
        assertEq(IERC20(Base.USDC).balanceOf(account), 1500e6, "USDC only passed through");
    }

    function testFork_noAllowanceIsLeftAfterAnExactApproval() public {
        handle(agentOp(permissionId, buy(Base.NVDA, 400e6), block.timestamp));

        assertEq(IERC20(Base.USDC).allowance(account, Base.METADEX_ROUTER), 0);
    }

    function buy(address stock, uint256 usdc) internal view returns (UserOpCalls.Call[] memory) {
        return TradeCalls.pair(
            TradeCalls.approve(Base.USDC, Base.METADEX_ROUTER, usdc),
            TradeCalls.exactInputSingle(
                Base.METADEX_ROUTER, Base.USDC, stock, Base.STOCK_USDC_SPACING, account, usdc, 1
            )
        );
    }
}

/// @notice A route KyberSwap's API built for the fork account (`test/fixtures/calldata/kyber-fork-buy-aapl.json`),
/// run at the block it was built for: `TradePolicy` reads its outer layer, and Kyber's router and executor fill it.
contract TradePolicyKyberForkTest is AccountTest {
    address internal constant USDC_HOLDER = 0x4A7af46bC8aBc00048c6c7920a1488DAF568366c;

    string internal route;
    PermissionId internal permissionId;

    function setUp() public {
        route = vm.readFile("test/fixtures/calldata/kyber-fork-buy-aapl.json");
        vm.createSelectFork("base", vm.parseJsonUint(route, ".block"));
        setUpAccount();
        assertEq(account, vm.parseJsonAddress(route, ".recipient"), "the account the route was built for");
        permissionId = enable(agentSession(Agents.momentum(), keccak256("momentum")));
        vm.prank(USDC_HOLDER);
        IERC20(Base.USDC).transfer(account, 500e6);
    }

    function testFork_aKyberRouteFills() public {
        UserOpCalls.Call[] memory calls = TradeCalls.pair(
            TradeCalls.approve(Base.USDC, Base.KYBER_ROUTER, 500e6),
            UserOpCalls.Call(Base.KYBER_ROUTER, 0, vm.parseJsonBytes(route, ".data"))
        );

        handle(agentOp(permissionId, calls, block.timestamp));

        assertEq(IERC20(Base.USDC).balanceOf(account), 0, "paid $500");
        // The route asks at least its quote less its 1% slippage.
        assertGe(IERC20(Base.AAPL).balanceOf(account), vm.parseJsonUint(route, ".amountOut") * 99 / 100);
        assertEq(IERC20(Base.USDC).allowance(account, Base.KYBER_ROUTER), 0, "no allowance left");
    }
}

/// @notice A route 0x's API built for the fork account (`test/fixtures/calldata/zerox-fork-buy-aapl.json`), run at the
/// block it was built for: `TradePolicy` reads `AllowanceHolder.exec` and the Settler's slippage terms, and 0x's
/// contracts fill it.
contract TradePolicyZeroExForkTest is AccountTest {
    address internal constant USDC_HOLDER = 0x4A7af46bC8aBc00048c6c7920a1488DAF568366c;

    string internal route;
    PermissionId internal permissionId;

    function setUp() public {
        route = vm.readFile("test/fixtures/calldata/zerox-fork-buy-aapl.json");
        vm.createSelectFork("base", vm.parseJsonUint(route, ".block"));
        setUpAccount();
        assertEq(account, vm.parseJsonAddress(route, ".recipient"), "the account the route was built for");
        assertEq(vm.parseJsonAddress(route, ".settler"), Base.SETTLER, "the Settler the agent lists");
        permissionId = enable(agentSession(Agents.momentum(), keccak256("momentum")));
        vm.prank(USDC_HOLDER);
        IERC20(Base.USDC).transfer(account, 500e6);
    }

    function testFork_aZeroExRouteFills() public {
        UserOpCalls.Call[] memory calls = TradeCalls.pair(
            TradeCalls.approve(Base.USDC, Base.ALLOWANCE_HOLDER, 500e6),
            UserOpCalls.Call(Base.ALLOWANCE_HOLDER, 0, vm.parseJsonBytes(route, ".data"))
        );

        handle(agentOp(permissionId, calls, block.timestamp));

        assertEq(IERC20(Base.USDC).balanceOf(account), 0, "paid $500");
        assertGe(IERC20(Base.AAPL).balanceOf(account), vm.parseJsonUint(route, ".minAmountOut"), "at least its minimum");
        assertEq(IERC20(Base.USDC).allowance(account, Base.ALLOWANCE_HOLDER), 0, "no allowance left");
    }
}
