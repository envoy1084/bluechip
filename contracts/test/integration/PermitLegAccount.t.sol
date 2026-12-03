// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {ERC4337} from "solady/accounts/ERC4337.sol";

import {SessionHook} from "namera/hooks/SessionHook.sol";
import {UserOpCalls} from "namera/policies/lib/UserOpCalls.sol";
import {PermissionId} from "namera/smart-sessions/DataTypes.sol";

import {TradeGuard} from "../../src/core/TradeGuard.sol";
import {AgentConfig} from "../../src/core/libraries/AgentConfig.sol";
import {Allowances} from "../../src/core/libraries/Allowances.sol";
import {Catalog} from "../../src/core/libraries/Catalog.sol";
import {AccountTest} from "../utils/AccountTest.sol";
import {Agents} from "../utils/Agents.sol";
import {Base} from "../utils/Base.sol";
import {BytecodeFixtures} from "../utils/BytecodeFixtures.sol";
import {IEntryPoint} from "../utils/IEntryPoint.sol";
import {TestPermit2, TestPermitRouter, TestPermitVenue} from "../utils/LegStandIns.sol";
import {TestFeed, TestToken} from "../utils/StandIns.sol";
import {TradeCalls} from "../utils/TradeCalls.sol";

/// @notice A leg of three calls through the stack `TradeGuard` runs in on Base: approving Permit2, allowing a router on
/// it, and the router's swap, as a Uniswap v4 venue's would be. Smart Sessions validates it with the guard, Kernel runs
/// it through `executeUserOp`, and `SessionHook` runs the guard around the calls, which checks Permit2's allowance after
/// them through the adapter's list. NVDA is at $100.
contract PermitLegAccountTest is AccountTest {
    /// @dev Monday 2026-11-30 13:20 UTC.
    uint256 internal constant NOW = 1_796_040_000;
    uint48 internal constant EXPIRY = uint48(NOW + 1 hours);

    TestPermit2 internal permit2 = new TestPermit2();
    TestPermitRouter internal permitRouter = new TestPermitRouter(permit2);
    PermissionId internal permissionId;

    function setUp() public {
        vm.chainId(Base.CHAIN_ID);
        vm.warp(NOW);
        BytecodeFixtures.install();
        vm.etch(Base.USDC, address(new TestToken("USDC", 6)).code);
        address[4] memory stocks = [Base.NVDA, Base.MSTR, Base.AAPL, Base.TSLA];
        address[4] memory feeds;
        for (uint256 i; i < 4; ++i) {
            vm.etch(stocks[i], address(new TestToken("STOCK", 8)).code);
            TestFeed feed = new TestFeed();
            feed.set(100e8, NOW - 60, NOW - 60);
            feeds[i] = address(feed);
        }
        TestFeed sequencer = new TestFeed();
        sequencer.set(0, NOW - 2 hours, NOW - 2 hours);
        setUpGuardedAccount();

        Catalog.Init memory init = Agents.catalog(
            Agents.Adapters(address(slipstream), address(kyber), address(zeroEx)), address(sequencer), feeds
        );
        Catalog.Venue[] memory venues = new Catalog.Venue[](4);
        for (uint256 i; i < 3; ++i) {
            venues[i] = init.venues[i];
        }
        venues[3] = Catalog.Venue(
            address(new TestPermitVenue(false)), address(permitRouter), abi.encodePacked(address(permit2))
        );
        init.venues = venues;

        AgentConfig.Init memory agentInit = Agents.momentum(publish(init), address(rules), Base.SESSION_HOOK);
        agentInit.venues = new uint8[](2);
        (agentInit.venues[0], agentInit.venues[1]) = (Agents.METADEX, 3);
        TestToken(Base.USDC).mint(account, 5000e6);
        permissionId = enable(agentSession(agentInit, keccak256("permit leg"), true));
        permitRouter.setRate(Base.USDC, Base.NVDA, 1e18);
    }

    function test_aPermit2BuyIsIncludedAndLeavesNoAllowance() public {
        ERC4337.PackedUserOperation memory op = guardedOp(permissionId, permitBuy(100e6), NOW);

        vm.expectEmit(true, true, true, false, address(entryPoint));
        emit IEntryPoint.UserOperationEvent(entryPoint.getUserOpHash(op), account, address(0), 0, true, 0, 0);
        handle(op);

        assertEq(TestToken(Base.NVDA).balanceOf(account), 1e8, "the share bought");
        (uint160 allowed,,) = permit2.allowance(account, Base.USDC, address(permitRouter));
        assertEq(allowed, 0, "Permit2's allowance used up");
        assertEq(guard.spent(Agents.MOMENTUM, Base.SESSION_HOOK, account, NOW), 100e6, "the cash spent today");
    }

    /// @dev On the account's standing approval of Permit2 (as its users give once), the leg only allows the router on
    /// Permit2, and the router takes a dollar less: Permit2's allowance is left, which only the adapter's list names.
    function test_aPermit2AllowanceLeftIsIncludedButUndone() public {
        vm.prank(account);
        TestToken(Base.USDC).approve(address(permit2), type(uint256).max);
        permitRouter.setShort(1e6);
        UserOpCalls.Call[] memory calls = permitBuy(100e6);
        UserOpCalls.Call[] memory onStanding = new UserOpCalls.Call[](2);
        (onStanding[0], onStanding[1]) = (calls[1], calls[2]);
        ERC4337.PackedUserOperation memory op = guardedOp(permissionId, onStanding, NOW);

        bytes memory query =
            abi.encodeWithSignature("allowance(address,address,address)", account, Base.USDC, address(permitRouter));
        bytes memory violation = abi.encodeWithSelector(
            SessionHook.ExecutionPolicyViolation.selector,
            permissionId,
            address(guard),
            abi.encodeWithSelector(Allowances.AllowanceLeft.selector, address(permit2), query)
        );
        vm.expectEmit(true, true, false, true, address(entryPoint));
        emit IEntryPoint.UserOperationRevertReason(entryPoint.getUserOpHash(op), account, op.nonce, violation);
        handle(op);

        assertEq(TestToken(Base.USDC).balanceOf(account), 5000e6, "the cash kept");
        assertEq(TestToken(Base.NVDA).balanceOf(account), 0, "no share bought");
    }

    function permitBuy(uint256 cost) internal view returns (UserOpCalls.Call[] memory calls) {
        calls = new UserOpCalls.Call[](3);
        calls[0] = TradeCalls.approve(Base.USDC, address(permit2), cost);
        // The amounts here fit Permit2's 160 bits.
        // forge-lint: disable-next-line(unsafe-typecast)
        bytes memory allow =
            abi.encodeCall(TestPermit2.approve, (Base.USDC, address(permitRouter), uint160(cost), EXPIRY));
        calls[1] = UserOpCalls.Call(address(permit2), 0, allow);
        calls[2] = UserOpCalls.Call(
            address(permitRouter), 0, abi.encodeCall(TestPermitRouter.swap, (Base.USDC, Base.NVDA, cost, account, 1))
        );
    }
}
