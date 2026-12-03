// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {ERC4337} from "solady/accounts/ERC4337.sol";

import {VALIDATION_FAILED, VALIDATION_SUCCESS} from "namera/policies/lib/PolicyBase.sol";
import {PolicyStorage} from "namera/policies/lib/PolicyStorage.sol";
import {UserOpCalls} from "namera/policies/lib/UserOpCalls.sol";

import {TradeGuard} from "../../../../src/core/TradeGuard.sol";
import {AgentConfig} from "../../../../src/core/libraries/AgentConfig.sol";
import {StandardRules} from "../../../../src/rules/StandardRules.sol";
import {GuardTest} from "../../../utils/GuardTest.sol";
import {Rules} from "../../../utils/Rules.sol";
import {TradeCalls} from "../../../utils/TradeCalls.sol";

/// @notice A guard's ledger answering what a test sets, as a wrong or hostile earlier release could.
contract TestLedger {
    uint256 internal immutable SPENT;

    constructor(uint256 spent_) {
        SPENT = spent_;
    }

    function spent(bytes32, address, address, uint256) external view returns (uint256) {
        return SPENT;
    }
}

/// @notice Moving an agent to a later release (`next`, with its own `StandardRules`): the execution slot carries
/// today's cash and the rules' ledgers over from the release it leaves, keeping the larger of each.
contract CarryTest is GuardTest {
    TradeGuard internal next;
    StandardRules internal nextRules;
    bytes32 internal key;

    function setUp() public override {
        super.setUp();
        next = new TradeGuard(configs, pricing, hook);
        nextRules = new StandardRules();
        key = PolicyStorage.configKey(AGENT, hook);
        configure(withUnits(trader()));
    }

    function test_todaysCashCarriesOver() public {
        run(buy(address(stocks[0]), 300e6, 3e8));

        move(moved(guard, true));

        assertEq(next.spent(AGENT, hook, account, block.timestamp), 300e6);
    }

    function test_carriedCashCountsAgainstTheDay() public {
        run(buy(address(stocks[0]), 300e6, 3e8));
        AgentConfig.Init memory init = moved(guard, true);
        init.dailyCash = 500e6;

        move(init);

        assertEq(validateOnNext(buy(address(stocks[0]), 300e6, 3e8)), VALIDATION_FAILED, "over the day with the carry");
        assertEq(validateOnNext(buy(address(stocks[0]), 200e6, 2e8)), VALIDATION_SUCCESS, "what's left of it");
    }

    function test_onlyTheExecutionSlotCarries() public {
        run(buy(address(stocks[0]), 300e6, 3e8));

        vm.prank(SMART_SESSIONS);
        next.initializeWithMultiplexer(account, SESSION, abi.encode(moved(guard, true)));

        assertEq(next.spent(AGENT, hook, account, block.timestamp), 0);
    }

    function test_aHostileLedgerOnlyMakesTheAgentStricter() public {
        move(moved(address(new TestLedger(type(uint128).max)), false));

        assertEq(validateOnNext(buy(address(stocks[0]), 5e6, 0.05e8)), VALIDATION_FAILED);
    }

    function test_aLedgerAnsweringPast128BitsOnlyMakesTheAgentStricter() public {
        move(moved(address(new TestLedger(1 << 128)), false));

        assertEq(next.spent(AGENT, hook, account, block.timestamp), type(uint128).max);
    }

    function test_aLedgerAnsweringNothingChangesNothing() public {
        move(moved(address(new TestLedger(0)), false));

        assertEq(next.spent(AGENT, hook, account, block.timestamp), 0);
    }

    function test_theSlippageLedgerCarriesOver() public {
        run(buy(address(stocks[0]), 100e6, 0.995e8));
        (uint256 lost,) = rules.slippageLedger(address(guard), key, account);

        move(moved(guard, true));

        (uint256 carried, uint256 updatedAt) = nextRules.slippageLedger(address(next), key, account);
        assertGt(lost, 0, "the trade lost something");
        assertEq(abi.encode(carried, updatedAt), abi.encode(lost, block.timestamp));
    }

    function test_eachTokensUnitsCarryOver() public {
        run(buy(address(stocks[0]), 300e6, 3e8));
        uint256 day = block.timestamp / 1 days;

        move(moved(guard, true));

        assertEq(nextRules.unitsMoved(address(next), key, address(stocks[0]), account, day), 3e8);
    }

    function test_fillingARuleSetTheAgentDoesntListIsRefused() public {
        AgentConfig.Init memory init = moved(guard, true);
        init.carry.ruleSets[0].to = address(new StandardRules());

        vm.prank(SMART_SESSIONS);
        next.initializeWithMultiplexer(account, SESSION, abi.encode(init));
        vm.expectRevert(abi.encodeWithSelector(TradeGuard.NotTheAgentsRuleSet.selector, init.carry.ruleSets[0].to));
        vm.prank(hook);
        next.initializeWithMultiplexer(account, EXECUTION, abi.encode(init));
    }

    /// @dev The trader with unit limits of 10 shares an operation and 50 a day, on the next release's rules, moving
    /// from `fromGuard` (and its rules when `withRules`).
    function moved(address fromGuard, bool withRules) internal view returns (AgentConfig.Init memory init) {
        init = withUnits(trader());
        init.ruleSets[0].ruleSet = address(nextRules);
        init.carry.fromGuard = fromGuard;
        init.carry.fromHook = hook;
        if (!withRules) return init;
        init.carry.ruleSets = new AgentConfig.RuleSetCarry[](1);
        init.carry.ruleSets[0] = AgentConfig.RuleSetCarry(address(rules), address(nextRules));
    }

    function moved(TradeGuard fromGuard, bool withRules) internal view returns (AgentConfig.Init memory) {
        return moved(address(fromGuard), withRules);
    }

    function withUnits(AgentConfig.Init memory init) internal pure returns (AgentConfig.Init memory) {
        uint128[] memory perOperation = new uint128[](3);
        uint128[] memory perDay = new uint128[](3);
        for (uint256 i; i < 3; ++i) {
            (perOperation[i], perDay[i]) = (10e8, 50e8);
        }
        init.ruleSets[0].rules = abi.encodePacked(init.ruleSets[0].rules, Rules.unitLimits(perOperation, perDay));
        return init;
    }

    /// @notice Installs `init` on the next release in both slots, as enabling the moved session does.
    function move(AgentConfig.Init memory init) internal {
        vm.prank(SMART_SESSIONS);
        next.initializeWithMultiplexer(account, SESSION, abi.encode(init));
        vm.prank(hook);
        next.initializeWithMultiplexer(account, EXECUTION, abi.encode(init));
    }

    function validateOnNext(UserOpCalls.Call[] memory calls) internal returns (uint256) {
        ERC4337.PackedUserOperation memory op;
        op.sender = account;
        op.callData = TradeCalls.execute(calls, block.timestamp);
        vm.prank(SMART_SESSIONS);
        return next.checkUserOpPolicy(SESSION, op);
    }
}
