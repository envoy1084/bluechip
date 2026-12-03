// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {AgentConfigs} from "../../../src/core/AgentConfigs.sol";
import {AgentConfig} from "../../../src/core/libraries/AgentConfig.sol";
import {ConfigStore} from "../../../src/core/libraries/ConfigStore.sol";
import {NEEDS_ALL_PRICED, NEEDS_PORTFOLIO, NEEDS_TRADABLE_PRICED} from "../../../src/interfaces/IRuleSet.sol";
import {StandardRules} from "../../../src/rules/StandardRules.sol";
import {GuardTest} from "../../utils/GuardTest.sol";
import {AgentConfigHarness} from "../../utils/Harnesses.sol";
import {Rules} from "../../utils/Rules.sol";

/// @notice `AgentConfigs`: a configuration is checked against its catalog and rule sets, then stored once at the
/// address its bytes determine.
contract AgentConfigsTest is GuardTest {
    function test_publishingStoresThePackedConfigurationWhereAddressOfSays() public {
        bytes memory initData = abi.encode(trader());
        address predicted = configs.addressOf(initData);

        address published = configs.publish(initData);

        assertEq(published, predicted, "where addressOf said");
        assertEq(ConfigStore.load(published), new AgentConfigHarness().pack(initData), "the packed bytes");
    }

    function test_publishingAgainReturnsTheSameAddressAndChecksNothing() public {
        bytes memory initData = abi.encode(trader());
        address first = configs.publish(initData);

        vm.expectCall(address(rules), abi.encodeWithSelector(StandardRules.validate.selector), 0);
        address second = configs.publish(initData);

        assertEq(second, first);
    }

    function test_termsOfLeavesOutWhoseAgentItIs() public {
        AgentConfig.Init memory other = trader();
        other.agent = keccak256("another agent");
        other.lane = 9;

        assertEq(
            configs.termsOf(configs.publish(abi.encode(other))), configs.termsOf(configs.publish(abi.encode(trader())))
        );
    }

    function test_aRuleSetThatDoesntSayItIsOneIsRefused() public {
        AgentConfig.Init memory init = trader();
        init.ruleSets[0].ruleSet = address(usdc);

        assertRefused(init, abi.encodeWithSelector(AgentConfigs.NotARuleSet.selector, address(usdc)));
    }

    function test_anyoneMayPublish() public {
        vm.prank(makeAddr("anyone"));
        address published = configs.publish(abi.encode(trader()));

        assertEq(published, configs.addressOf(abi.encode(trader())));
    }

    function test_anUnpublishedCatalogIsRefused() public {
        AgentConfig.Init memory init = trader();
        init.catalog = makeAddr("not published");
        assertRefused(init, abi.encodeWithSelector(AgentConfigs.CatalogNotPublished.selector, init.catalog));
    }

    function test_anAssetOutsideTheCatalogIsRefused() public {
        AgentConfig.Init memory init = trader();
        init.assets[2] = 5;
        assertRefused(init, abi.encodeWithSelector(AgentConfigs.NotInCatalog.selector, 5));
    }

    function test_aVenueOutsideTheCatalogIsRefused() public {
        AgentConfig.Init memory init = trader();
        init.venues[0] = 3;
        assertRefused(init, abi.encodeWithSelector(AgentConfigs.NotInCatalog.selector, 3));
    }

    function test_portfolioRulesInTheTradedScopeAreRefused() public {
        AgentConfig.Init memory init = withRules(trader(), Rules.stockCap(3000));
        assertRefused(
            init,
            abi.encodeWithSelector(
                AgentConfigs.NeedsNotMet.selector, address(rules), NEEDS_PORTFOLIO | NEEDS_ALL_PRICED
            )
        );
    }

    function test_portfolioRulesOverAnUnpricedAssetAreRefused() public {
        AgentConfig.Init memory init = withRules(trader(), Rules.cashReserve(1000));
        init.scope = AgentConfig.PORTFOLIO;
        init.assets[2] = UNPRICED;
        assertRefused(
            init,
            abi.encodeWithSelector(
                AgentConfigs.NeedsNotMet.selector, address(rules), NEEDS_PORTFOLIO | NEEDS_ALL_PRICED
            )
        );
    }

    function test_aStopLossOverATradableUnpricedAssetIsRefused() public {
        AgentConfig.Init memory init = withRules(trader(), Rules.stopLossFloor(new uint128[](3)));
        init.assets[2] = UNPRICED;
        init.tradable = 0x7;
        assertRefused(
            init, abi.encodeWithSelector(AgentConfigs.NeedsNotMet.selector, address(rules), NEEDS_TRADABLE_PRICED)
        );
    }

    function test_aStopLossWithAnUnpricedAssetHeldOnlyIsAccepted() public {
        AgentConfig.Init memory init = withRules(
            trader(), abi.encodePacked(Rules.stopLossFloor(new uint128[](3)), Rules.slippageBudget(40e18, 7 days))
        );
        init.assets[2] = UNPRICED;
        configs.publish(abi.encode(init));
    }

    function test_anOpaqueVenueWithoutALossBoundIsRefused() public {
        AgentConfig.Init memory init = withRules(trader(), Rules.tradeSize(5e18, 1000e18));
        init.venues = venues(SLIPSTREAM, KYBER);
        assertRefused(init, abi.encodeWithSelector(AgentConfigs.LossUnbounded.selector));
    }

    function test_anOpaqueVenueWithASlippageBudgetIsAccepted() public {
        AgentConfig.Init memory init = withRules(trader(), Rules.slippageBudget(40e18, 7 days));
        init.venues = venues(SLIPSTREAM, ZEROX);
        configs.publish(abi.encode(init));
    }

    /// @dev A move of an unpriced asset makes the outcome unpriced, which the slippage budget doesn't judge.
    function test_anOpaqueVenueWithATradableUnpricedAssetIsRefused() public {
        AgentConfig.Init memory init = withUnpriced(trader());
        init.venues = venues(SLIPSTREAM, KYBER);
        assertRefused(init, abi.encodeWithSelector(AgentConfigs.LossUnbounded.selector));
    }

    function test_anOpaqueVenueWithAnUnpricedAssetHeldOnlyIsAccepted() public {
        AgentConfig.Init memory init = withRules(trader(), Rules.slippageBudget(40e18, 7 days));
        init.assets[2] = UNPRICED;
        init.venues = venues(SLIPSTREAM, KYBER);
        configs.publish(abi.encode(init));
    }

    /// @dev A fair-price collar judges one operation; an agent repeats operations as often as it likes.
    function test_anOpaqueVenueWithOnlyAFairPriceCollarIsRefused() public {
        AgentConfig.Init memory init = withRules(trader(), Rules.fairPrice(100, 50));
        init.venues = venues(SLIPSTREAM, KYBER);
        assertRefused(init, abi.encodeWithSelector(AgentConfigs.LossUnbounded.selector));
    }

    /// @dev Buys spend cash, which the cash limits bound.
    function test_aBuyOnlyAgentWithNoRulesAtAllIsAccepted() public {
        AgentConfig.Init memory init = trader();
        init.mode = AgentConfig.BUY;
        init.ruleSets = new AgentConfig.RuleSet[](0);
        configs.publish(abi.encode(init));
    }

    function test_anAgentThatSellsWithNoBoundIsRefused() public {
        AgentConfig.Init memory init = withRules(trader(), Rules.fairPrice(100, 50));
        init.mode = AgentConfig.SELL;
        assertRefused(init, abi.encodeWithSelector(AgentConfigs.SalesUnbounded.selector));
    }

    function test_anAgentThatSellsWithUnitLimitsIsAccepted() public {
        configs.publish(abi.encode(withRules(trader(), Rules.unitLimits(units(10e8), units(50e8)))));
    }

    function test_anAgentThatSellsAnUnpricedAssetOnASlippageBudgetIsRefused() public {
        AgentConfig.Init memory init = withRules(trader(), Rules.slippageBudget(40e18, 7 days));
        init.assets[2] = UNPRICED;
        init.tradable = 0x7;
        assertRefused(init, abi.encodeWithSelector(AgentConfigs.SalesUnbounded.selector));
    }

    function test_anAgentThatSellsAnUnpricedAssetWithUnitLimitsIsAccepted() public {
        AgentConfig.Init memory init = withRules(trader(), Rules.unitLimits(units(10e8), units(50e8)));
        init.assets[2] = UNPRICED;
        init.tradable = 0x7;
        configs.publish(abi.encode(init));
    }

    function test_aRuleSetRefusingItsRulesRevertsWithItsError() public {
        AgentConfig.Init memory init = withRules(trader(), Rules.fairPrice(10_001, 50));
        assertRefused(init, abi.encodeWithSelector(StandardRules.InvalidRule.selector, 2));
    }

    function assertRefused(AgentConfig.Init memory init, bytes memory expected) internal {
        vm.expectRevert(expected);
        configs.publish(abi.encode(init));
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
