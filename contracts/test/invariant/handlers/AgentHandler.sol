// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {CommonBase} from "forge-std/Base.sol";
import {StdUtils} from "forge-std/StdUtils.sol";
import {ERC4337} from "solady/accounts/ERC4337.sol";

import {UserOpCalls} from "namera/policies/lib/UserOpCalls.sol";

import {TradePolicy} from "../../../src/TradePolicy.sol";
import {Agents} from "../../utils/Agents.sol";
import {Base} from "../../utils/Base.sol";
import {TradeCalls} from "../../utils/TradeCalls.sol";

/// @notice One account's Momentum agent trading over four UTC days: buys and split buys of random sizes (some over the
/// limits), stated on random days (some earlier than ones already charged), through any of its sessions, and renewals
/// adding sessions. Records what the policy accepted, never what it should have: the invariants judge that.
contract AgentHandler is CommonBase, StdUtils {
    uint256 public constant START = 1_796_040_000;
    uint256 public constant DAYS = 4;
    uint256 internal constant FAILED = 1;

    TradePolicy public immutable policy;
    address public immutable multiplexer;
    address public immutable account;

    bytes32[] public sessions;
    /// @dev USDC of accepted buys per day (0 to `DAYS - 1`).
    uint256[DAYS] public accepted;
    /// @dev The largest USDC an accepted operation put into one stock.
    uint256 public largestAcceptedPerStock;
    /// @dev The latest day an accepted buy was charged to, and whether any was.
    uint256 public latestDay;
    bool public charged;
    /// @dev Buys accepted for a day earlier than one already charged.
    uint256 public acceptedForAnEarlierDay;

    constructor(TradePolicy policy_, address multiplexer_, address account_, bytes32 firstSession) {
        policy = policy_;
        multiplexer = multiplexer_;
        account = account_;
        sessions.push(firstSession);
    }

    function sessionCount() external view returns (uint256) {
        return sessions.length;
    }

    function buy(uint256 usdc, uint256 day, uint256 session) external {
        usdc = bound(usdc, 1, 700e6);
        _submit(_pair(usdc), usdc, usdc, bound(day, 0, DAYS - 1), session);
    }

    function splitBuy(uint256 first, uint256 second, uint256 day, uint256 session) external {
        first = bound(first, 1, 400e6);
        second = bound(second, 1, 400e6);
        UserOpCalls.Call[] memory a = _pair(first);
        UserOpCalls.Call[] memory b = _pair(second);
        _submit(
            TradeCalls.pairs(a[0], a[1], b[0], b[1]), first + second, first + second, bound(day, 0, DAYS - 1), session
        );
    }

    function renew(uint256 salt) external {
        bytes32 id = keccak256(abi.encode("renewal", salt, sessions.length));
        vm.prank(multiplexer);
        policy.initializeWithMultiplexer(account, id, Agents.encode(Agents.momentum()));
        sessions.push(id);
    }

    function _submit(UserOpCalls.Call[] memory calls, uint256 usdc, uint256 perStock, uint256 day, uint256 session)
        internal
    {
        ERC4337.PackedUserOperation memory op;
        op.sender = account;
        op.callData = TradeCalls.execute(calls, START + day * 1 days);
        vm.prank(multiplexer);
        uint256 validation = policy.checkUserOpPolicy(sessions[bound(session, 0, sessions.length - 1)], op);
        if (validation == FAILED) return;

        if (charged && day < latestDay) ++acceptedForAnEarlierDay;
        accepted[day] += usdc;
        if (perStock > largestAcceptedPerStock) largestAcceptedPerStock = perStock;
        if (!charged || day > latestDay) latestDay = day;
        charged = true;
    }

    function _pair(uint256 usdc) internal view returns (UserOpCalls.Call[] memory) {
        return TradeCalls.pair(
            TradeCalls.approve(Base.USDC, Base.METADEX_ROUTER, usdc),
            TradeCalls.exactInputSingle(
                Base.METADEX_ROUTER, Base.USDC, Base.NVDA, Base.STOCK_USDC_SPACING, account, usdc, 1
            )
        );
    }
}
