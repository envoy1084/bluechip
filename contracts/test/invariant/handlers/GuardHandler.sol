// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {Test} from "forge-std/Test.sol";

import {ERC4337} from "solady/accounts/ERC4337.sol";

import {VALIDATION_SUCCESS} from "namera/policies/lib/PolicyBase.sol";
import {UserOpCalls} from "namera/policies/lib/UserOpCalls.sol";

import {TradeGuard} from "../../../src/TradeGuard.sol";
import {TestPermitRouter} from "../../utils/LegStandIns.sol";
import {SetupCalls} from "../../utils/SetupCalls.sol";
import {TestRouter, TestToken} from "../../utils/StandIns.sol";
import {TradeCalls} from "../../utils/TradeCalls.sol";

/// @notice Random operations of one agent through the guard: buys and sells of two stocks at prices up to 10% either
/// side of fair, Permit2 buys whose setup is random (`SetupCalls`), and time passing. The handler is the account, its
/// hook and its Smart Sessions at once (no pranks, which the invariant runner's own would clash with). Each operation
/// runs as one does, `preCheck`, the calls, `postCheck`, inside a call that reverts whole when the guard refuses (as
/// the account's execution would), so only included operations change anything; a random leg runs only once it passes
/// validation, as a bundler would include it.
contract GuardHandler is Test {
    TradeGuard internal immutable GUARD;
    TestRouter internal immutable ROUTER;
    TestToken internal immutable USDC;
    TestToken[2] internal stocks;
    bytes32 internal immutable SESSION;

    /// @dev The stocks' feed prices, whole dollars.
    uint256[2] internal PRICES = [uint256(100), uint256(200)];

    /// @dev What random legs' setup calls name: Permit2, its router, a stranger, a foreign token.
    SetupCalls.Parts internal parts;

    uint256 public included;
    uint256 public refused;
    uint256 public invalid;

    constructor(
        TradeGuard guard,
        TestRouter router,
        TestToken usdc,
        TestToken[2] memory listed,
        bytes32 session,
        SetupCalls.Parts memory legParts
    ) {
        (GUARD, ROUTER, USDC, SESSION) = (guard, router, usdc, session);
        stocks = listed;
        parts = legParts;
    }

    /// @notice Installs the agent's configuration, as its hook, for itself.
    function configure(bytes calldata initData) external {
        GUARD.initializeWithMultiplexer(address(this), SESSION, initData);
    }

    /// @notice Buys stock `which` for `cost` USDC at a price up to 10% either side of its feed's (`skewBps`).
    function buy(uint256 which, uint256 cost, uint256 skewBps) external {
        uint256 index = bound(which, 0, 1);
        TestToken stock = stocks[index];
        cost = bound(cost, 1e6, 2000e6);
        // Shares (8 decimals) a fair price gives for `cost` (6), then skewed.
        uint256 shares = cost * 100 / PRICES[index] * (9000 + bound(skewBps, 0, 2000)) / 10_000;
        if (shares == 0) return;
        ROUTER.setRate(address(USDC), address(stock), shares, cost);
        _try(
            TradeCalls.pair(
                TradeCalls.approve(address(USDC), address(ROUTER), cost),
                TradeCalls.exactInputSingle(address(ROUTER), address(USDC), address(stock), 10, address(this), cost, 1)
            )
        );
    }

    /// @notice Sells some of stock `which` (at most what's held) at a price up to 10% either side of its feed's.
    function sell(uint256 which, uint256 shares, uint256 skewBps) external {
        uint256 index = bound(which, 0, 1);
        TestToken stock = stocks[index];
        uint256 held = stock.balanceOf(address(this));
        if (held == 0) return;
        shares = bound(shares, 1, held);
        uint256 proceeds = shares * PRICES[index] / 100 * (9000 + bound(skewBps, 0, 2000)) / 10_000;
        if (proceeds == 0) return;
        ROUTER.setRate(address(stock), address(USDC), proceeds, shares);
        _try(
            TradeCalls.pair(
                TradeCalls.approve(address(stock), address(ROUTER), shares),
                TradeCalls.exactInputSingle(
                    address(ROUTER), address(stock), address(USDC), 10, address(this), shares, 1
                )
            )
        );
    }

    /// @notice Buys stock 0 for `cost` USDC through Permit2's router, at its feed's price, with a setup `seed` chooses
    /// (as `LegsFuzzTest` does: the honest two calls, sometimes with a random third, or up to three random calls).
    function leg(uint256 seed, uint256 cost) external {
        SetupCalls.Parts memory legParts = parts;
        legParts.cost = bound(cost, 1e6, 2000e6);
        bool honest = seed & 1 == 1;
        uint256 setup = honest ? 2 + ((seed >> 1) & 1) : (seed >> 1) % 4;

        UserOpCalls.Call[] memory calls = new UserOpCalls.Call[](setup + 1);
        for (uint256 i; i < setup; ++i) {
            calls[i] = SetupCalls.pick(honest && i < 2 ? i : seed >> (8 + 8 * i), legParts);
        }
        bytes memory swap =
            abi.encodeCall(TestPermitRouter.swap, (address(USDC), address(stocks[0]), legParts.cost, address(this), 1));
        calls[setup] = UserOpCalls.Call(legParts.router, 0, swap);

        ERC4337.PackedUserOperation memory op;
        (op.sender, op.callData) = (address(this), TradeCalls.execute(calls, block.timestamp));
        if (GUARD.checkUserOpPolicy(SESSION, op) != VALIDATION_SUCCESS) {
            ++invalid;
            return;
        }
        _try(calls);
    }

    /// @notice Lets up to a day pass.
    function wait(uint256 seconds_) external {
        vm.warp(block.timestamp + bound(seconds_, 0, 1 days));
    }

    /// @notice One operation, reverting whole if the guard refuses it. Only this handler calls it.
    function operate(UserOpCalls.Call[] memory calls) external {
        require(msg.sender == address(this), "only the handler");
        bytes memory context = GUARD.preCheck(SESSION, address(this), TradeCalls.execute(calls, block.timestamp));
        for (uint256 i; i < calls.length; ++i) {
            (bool ok,) = calls[i].target.call(calls[i].data);
            require(ok, "call failed");
        }
        GUARD.postCheck(SESSION, address(this), context);
    }

    function _try(UserOpCalls.Call[] memory calls) private {
        try this.operate(calls) {
            ++included;
        } catch {
            ++refused;
        }
    }
}
