// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {CommonBase} from "forge-std/Base.sol";
import {StdUtils} from "forge-std/StdUtils.sol";

import {UserOpCalls} from "namera/policies/lib/UserOpCalls.sol";

import {TradeGuard} from "../../../src/TradeGuard.sol";
import {TestFeed, TestToken} from "../../utils/StandIns.sol";
import {TradeCalls} from "../../utils/TradeCalls.sol";

/// @notice One account's agent buying a $100 stock through the guard: buys losing random amounts to price, through any
/// of its sessions, with random waits between them and renewals adding sessions. Records the losses the guard
/// accepted and when, never what it should have: the invariants judge that.
contract GuardHandler is CommonBase, StdUtils {
    TradeGuard public immutable guard;
    address public immutable multiplexer;
    address public immutable account;
    TestToken internal immutable usdc;
    TestToken internal immutable stock;
    TestFeed internal immutable feed;
    bytes internal init;

    bytes32[] public sessions;
    /// @dev Every accepted buy's loss to price (USDC units), and its time.
    uint256[] public losses;
    uint256[] public times;

    constructor(
        TradeGuard guard_,
        address multiplexer_,
        address account_,
        TestToken usdc_,
        TestToken stock_,
        TestFeed feed_,
        bytes32 firstSession,
        bytes memory init_
    ) {
        guard = guard_;
        multiplexer = multiplexer_;
        account = account_;
        usdc = usdc_;
        stock = stock_;
        feed = feed_;
        sessions.push(firstSession);
        init = init_;
    }

    function acceptedCount() external view returns (uint256) {
        return losses.length;
    }

    /// @notice A buy of `cost` USDC for shares worth `loss` less (at $100, a share unit is worth a USDC unit).
    function buy(uint256 cost, uint256 loss, uint256 session) external {
        cost = bound(cost, 20e6, 500e6);
        loss = bound(loss, 0, 15e6);
        bytes32 id = sessions[bound(session, 0, sessions.length - 1)];

        usdc.mint(account, cost);

        UserOpCalls.Call[] memory calls = new UserOpCalls.Call[](1);
        calls[0] = TradeCalls.approve(address(usdc), address(0xbeef), 1);
        vm.prank(multiplexer);
        bytes memory context = guard.preCheck(id, account, TradeCalls.execute(calls, vm.getBlockTimestamp()));
        usdc.burn(account, cost);
        stock.mint(account, cost - loss);

        vm.prank(multiplexer);
        try guard.postCheck(id, account, context) {
            losses.push(loss);
            times.push(vm.getBlockTimestamp());
        } catch {
            // The operation reverted: the account keeps its cash.
            stock.burn(account, cost - loss);
            usdc.mint(account, cost);
        }
    }

    /// @notice Time passes, and Chainlink's price is refreshed.
    function wait(uint256 seconds_) external {
        uint256 time = vm.getBlockTimestamp() + bound(seconds_, 0, 3 days);
        vm.warp(time);
        feed.set(100e8, time - 60, time - 60);
    }

    function renew(uint256 salt) external {
        bytes32 id = keccak256(abi.encode("renewal", salt, sessions.length));
        vm.prank(multiplexer);
        guard.initializeWithMultiplexer(account, id, init);
        sessions.push(id);
    }
}
