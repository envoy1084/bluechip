// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {ERC4337} from "solady/accounts/ERC4337.sol";

import {IExecutionPolicy} from "namera/hooks/interfaces/IExecutionPolicy.sol";
import {IPolicy, IUserOpPolicy} from "namera/policies/interfaces/IPolicy.sol";

import {TradeGuard} from "../../../../src/core/TradeGuard.sol";
import {AgentConfig} from "../../../../src/core/libraries/AgentConfig.sol";
import {
    IRuleSet,
    NEEDS_ALL_PRICED,
    NEEDS_PORTFOLIO,
    NEEDS_TRADABLE_PRICED
} from "../../../../src/interfaces/IRuleSet.sol";
import {StandardRules} from "../../../../src/rules/StandardRules.sol";
import {GuardTest} from "../../../utils/GuardTest.sol";
import {Rules} from "../../../utils/Rules.sol";

/// @notice Configuring an agent in both of its session's slots: stored once, checked against its catalog, and given
/// what its rule sets need.
contract ConfigureTest is GuardTest {
    function test_bothSlotsReadOneStoredConfiguration() public {
        vm.expectEmit(address(guard));
        emit IPolicy.PolicySet(SESSION, SMART_SESSIONS, account);
        configure(trader());

        address validation = guard.configOf(SESSION, SMART_SESSIONS, account);
        assertTrue(validation != address(0), "stored");
        assertEq(guard.configOf(SESSION, hook, account), validation, "the same data contract for both");
    }

    function test_theGuardIsBothKindsOfPolicy() public view {
        assertTrue(guard.supportsInterface(type(IUserOpPolicy).interfaceId), "user operation policy");
        assertTrue(guard.supportsInterface(type(IExecutionPolicy).interfaceId), "execution policy");
        assertTrue(guard.supportsInterface(type(IPolicy).interfaceId), "policy");
        assertTrue(guard.supportsInterface(0x01ffc9a7), "ERC-165");
        assertFalse(guard.supportsInterface(0xdeadbeef), "anything else");
    }

    function test_anUnpublishedCatalogIsRefused() public {
        AgentConfig.Init memory init = trader();
        init.catalog = makeAddr("not published");
        assertRefused(init, abi.encodeWithSelector(TradeGuard.CatalogNotPublished.selector, init.catalog));
    }

    function test_anAssetOutsideTheCatalogIsRefused() public {
        AgentConfig.Init memory init = trader();
        init.assets[2] = 5;
        assertRefused(init, abi.encodeWithSelector(TradeGuard.NotInCatalog.selector, 5));
    }

    function test_aVenueOutsideTheCatalogIsRefused() public {
        AgentConfig.Init memory init = trader();
        init.venues[0] = 3;
        assertRefused(init, abi.encodeWithSelector(TradeGuard.NotInCatalog.selector, 3));
    }

    function test_portfolioRulesInTheTradedScopeAreRefused() public {
        AgentConfig.Init memory init = withRules(trader(), Rules.stockCap(3000));
        assertRefused(
            init,
            abi.encodeWithSelector(TradeGuard.NeedsNotMet.selector, address(rules), NEEDS_PORTFOLIO | NEEDS_ALL_PRICED)
        );
    }

    function test_portfolioRulesOverAnUnpricedAssetAreRefused() public {
        AgentConfig.Init memory init = withRules(trader(), Rules.cashReserve(1000));
        init.scope = AgentConfig.PORTFOLIO;
        init.assets[2] = UNPRICED;
        assertRefused(
            init,
            abi.encodeWithSelector(TradeGuard.NeedsNotMet.selector, address(rules), NEEDS_PORTFOLIO | NEEDS_ALL_PRICED)
        );
    }

    function test_aStopLossOverATradableUnpricedAssetIsRefused() public {
        AgentConfig.Init memory init = withRules(trader(), Rules.stopLossFloor(new uint128[](3)));
        init.assets[2] = UNPRICED;
        init.tradable = 0x7;
        assertRefused(
            init, abi.encodeWithSelector(TradeGuard.NeedsNotMet.selector, address(rules), NEEDS_TRADABLE_PRICED)
        );
    }

    function test_aStopLossWithAnUnpricedAssetHeldOnlyIsAccepted() public {
        AgentConfig.Init memory init = withRules(
            trader(), abi.encodePacked(Rules.stopLossFloor(new uint128[](3)), Rules.slippageBudget(40e18, 7 days))
        );
        init.assets[2] = UNPRICED;
        configure(init);
    }

    function test_anOpaqueVenueWithoutALossBoundIsRefused() public {
        AgentConfig.Init memory init = withRules(trader(), Rules.tradeSize(5e18, 1000e18));
        init.venues = venues(SLIPSTREAM, KYBER);
        assertRefused(init, abi.encodeWithSelector(TradeGuard.LossUnbounded.selector));
    }

    function test_anOpaqueVenueWithASlippageBudgetIsAccepted() public {
        AgentConfig.Init memory init = withRules(trader(), Rules.slippageBudget(40e18, 7 days));
        init.venues = venues(SLIPSTREAM, ZEROX);
        configure(init);
    }

    /// @dev A fair-price collar judges one operation; an agent repeats operations as often as it likes.
    function test_anOpaqueVenueWithOnlyAFairPriceCollarIsRefused() public {
        AgentConfig.Init memory init = withRules(trader(), Rules.fairPrice(100, 50));
        init.venues = venues(SLIPSTREAM, KYBER);
        assertRefused(init, abi.encodeWithSelector(TradeGuard.LossUnbounded.selector));
    }

    /// @dev Buys spend cash, which the cash limits bound.
    function test_aBuyOnlyAgentWithNoRulesAtAllIsAccepted() public {
        AgentConfig.Init memory init = trader();
        init.mode = AgentConfig.BUY;
        init.ruleSets = new AgentConfig.RuleSet[](0);
        configure(init);
    }

    function test_anAgentThatSellsWithNoBoundIsRefused() public {
        AgentConfig.Init memory init = withRules(trader(), Rules.fairPrice(100, 50));
        init.mode = AgentConfig.SELL;
        assertRefused(init, abi.encodeWithSelector(TradeGuard.SalesUnbounded.selector));
    }

    function test_anAgentThatSellsWithUnitLimitsIsAccepted() public {
        configure(withRules(trader(), Rules.unitLimits(units(10e8), units(50e8))));
    }

    function test_anAgentThatSellsAnUnpricedAssetOnASlippageBudgetIsRefused() public {
        AgentConfig.Init memory init = withRules(trader(), Rules.slippageBudget(40e18, 7 days));
        init.assets[2] = UNPRICED;
        init.tradable = 0x7;
        assertRefused(init, abi.encodeWithSelector(TradeGuard.SalesUnbounded.selector));
    }

    function test_anAgentThatSellsAnUnpricedAssetWithUnitLimitsIsAccepted() public {
        AgentConfig.Init memory init = withRules(trader(), Rules.unitLimits(units(10e8), units(50e8)));
        init.assets[2] = UNPRICED;
        init.tradable = 0x7;
        configure(init);
    }

    function test_aRuleSetRefusingItsRulesRevertsWithItsError() public {
        AgentConfig.Init memory init = withRules(trader(), Rules.fairPrice(10_001, 50));
        assertRefused(init, abi.encodeWithSelector(StandardRules.InvalidRule.selector, 2));
    }

    function test_anUnconfiguredSessionIsNotInitialized() public {
        ERC4337.PackedUserOperation memory op;
        op.sender = account;
        vm.expectRevert(abi.encodeWithSelector(IPolicy.PolicyNotInitialized.selector, SESSION, SMART_SESSIONS, account));
        vm.prank(SMART_SESSIONS);
        guard.checkUserOpPolicy(SESSION, op);

        vm.expectRevert(abi.encodeWithSelector(IPolicy.PolicyNotInitialized.selector, SESSION, hook, account));
        vm.prank(hook);
        guard.preCheck(SESSION, account, "");
    }

    function test_configuringAgainWithTheSameSettingsStoresNothingNew() public {
        configure(trader());
        address first = guard.configOf(SESSION, SMART_SESSIONS, account);

        vm.prank(SMART_SESSIONS);
        guard.initializeWithMultiplexer(account, keccak256("renewed"), abi.encode(trader()));

        assertEq(guard.configOf(keccak256("renewed"), SMART_SESSIONS, account), first);
    }

    function test_aConfigurationAlreadyStoredIsntCheckedAgain() public {
        vm.prank(SMART_SESSIONS);
        guard.initializeWithMultiplexer(account, SESSION, abi.encode(trader()));

        vm.expectCall(address(rules), abi.encodeWithSelector(IRuleSet.validate.selector), 0);
        vm.prank(hook);
        guard.initializeWithMultiplexer(account, SESSION, abi.encode(trader()));
    }

    function assertRefused(AgentConfig.Init memory init, bytes memory expected) internal {
        vm.expectRevert(expected);
        vm.prank(SMART_SESSIONS);
        guard.initializeWithMultiplexer(account, SESSION, abi.encode(init));
    }

    function withRules(AgentConfig.Init memory init, bytes memory list)
        internal
        view
        returns (AgentConfig.Init memory)
    {
        init.ruleSets[0] = AgentConfig.RuleSet(address(rules), list);
        return init;
    }

    /// @dev The same limit for each of the trader's three assets.
    function units(uint128 amount) internal pure returns (uint128[] memory list) {
        list = new uint128[](3);
        (list[0], list[1], list[2]) = (amount, amount, amount);
    }

    function venues(uint8 a, uint8 b) internal pure returns (uint8[] memory list) {
        list = new uint8[](2);
        (list[0], list[1]) = (a, b);
    }
}
