// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {Test} from "forge-std/Test.sol";
import {ERC4337} from "solady/accounts/ERC4337.sol";

import {UserOpCalls} from "namera/policies/lib/UserOpCalls.sol";

import {TradePolicy} from "../../src/TradePolicy.sol";
import {TradeConfig} from "../../src/lib/TradeConfig.sol";
import {Agents} from "./Agents.sol";
import {Base} from "./Base.sol";
import {TradeCalls} from "./TradeCalls.sol";

/// @notice `TradePolicy` called as Smart Sessions calls it, for one account with the Momentum agent configured.
abstract contract TradePolicyTest is Test {
    /// @dev Monday 2026-11-30 13:20 UTC, in UTC day 20,787: `[1,795,996,800, 1,796,083,199]`.
    uint256 internal constant NOW = 1_796_040_000;
    uint256 internal constant TODAY_START = 1_795_996_800;
    uint256 internal constant TODAY_END = 1_796_083_199;
    /// @dev ERC-4337 validation data bounding an operation to today: `validAfter << 208 | validUntil << 160`.
    uint256 internal constant VALID_TODAY = (TODAY_START << 208) | (TODAY_END << 160);
    uint256 internal constant VALID = 0;
    uint256 internal constant FAILED = 1;

    bytes32 internal constant SESSION = keccak256("session: momentum");

    TradePolicy internal policy;
    address internal multiplexer = makeAddr("smart session");
    address internal account = makeAddr("account");

    function setUp() public virtual {
        policy = new TradePolicy(Base.USDC);
        configure(SESSION, Agents.momentum());
    }

    function configure(bytes32 id, TradeConfig.Init memory init) internal {
        vm.prank(multiplexer);
        policy.initializeWithMultiplexer(account, id, Agents.encode(init));
    }

    /// @notice The policy's answer for `account`'s operation making `calls`, stating `time`.
    function check(UserOpCalls.Call[] memory calls, uint256 time) internal returns (uint256) {
        return check(SESSION, TradeCalls.execute(calls, time));
    }

    function check(bytes32 id, bytes memory callData) internal returns (uint256) {
        return checkAs(multiplexer, id, callData);
    }

    /// @notice The policy's answer to `caller` (the multiplexer it sees) for `account`'s operation with `callData`.
    function checkAs(address caller, bytes32 id, bytes memory callData) internal returns (uint256) {
        ERC4337.PackedUserOperation memory op;
        op.sender = account;
        op.callData = callData;
        vm.prank(caller);
        return policy.checkUserOpPolicy(id, op);
    }

    function spentToday() internal view returns (uint256) {
        return policy.spent(SESSION, multiplexer, account, NOW);
    }

    // The worked examples' pairs, paying `account`.

    function buyNvda(uint256 usdc) internal view returns (UserOpCalls.Call[] memory) {
        return TradeCalls.pair(
            TradeCalls.approve(Base.USDC, Base.METADEX_ROUTER, usdc),
            TradeCalls.exactInputSingle(
                Base.METADEX_ROUTER, Base.USDC, Base.NVDA, Base.STOCK_USDC_SPACING, account, usdc, 1
            )
        );
    }

    function sellNvda(uint256 shares) internal view returns (UserOpCalls.Call[] memory) {
        return TradeCalls.pair(
            TradeCalls.approve(Base.NVDA, Base.METADEX_ROUTER, shares),
            TradeCalls.exactInputSingle(
                Base.METADEX_ROUTER, Base.NVDA, Base.USDC, Base.STOCK_USDC_SPACING, account, shares, 1
            )
        );
    }
}
