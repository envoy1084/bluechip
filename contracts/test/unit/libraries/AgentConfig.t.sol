// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {AgentConfig} from "../../../src/core/libraries/AgentConfig.sol";
import {GuardTest} from "../../utils/GuardTest.sol";
import {AgentConfigHarness} from "../../utils/Harnesses.sol";

/// @notice Packing an agent's configuration: what reads back, and the shapes it refuses before any catalog is read.
contract AgentConfigTest is GuardTest {
    AgentConfigHarness internal harness = new AgentConfigHarness();

    function test_everySettingReadsBack() public view {
        (
            uint8 mode,
            uint8 scope,
            AgentConfig.Prices memory prices,
            uint256 maxLegs,
            address readCatalog,
            address readHook,
            bytes32 agent,
            uint256 tradable,
            uint256 maxCashIn,
            uint256 dailyCash
        ) = harness.read(abi.encode(trader()));

        assertEq(
            abi.encode(mode, scope, prices, maxLegs, readCatalog, readHook, agent, tradable, maxCashIn, dailyCash),
            abi.encode(
                AgentConfig.BOTH,
                AgentConfig.TRADED,
                AgentConfig.Prices(true, 26 hours, 80 hours),
                uint256(4),
                catalog,
                hook,
                AGENT,
                uint256(0x3),
                uint256(1000e6),
                uint256(5000e6)
            )
        );
    }

    function test_theLaneReadsBack() public view {
        AgentConfig.Init memory init = trader();
        init.lane = 0xbeef;
        assertEq(harness.lane(abi.encode(init)), 0xbeef);
    }

    function test_theListsReadBackInOrder() public {
        AgentConfig.Init memory init = trader();
        init.venues = new uint8[](2);
        (init.venues[0], init.venues[1]) = (SLIPSTREAM, ZEROX);
        AgentConfig.RuleSet[] memory sets = new AgentConfig.RuleSet[](2);
        sets[0] = init.ruleSets[0];
        sets[1] = AgentConfig.RuleSet(makeAddr("another rule set"), hex"0102");
        init.ruleSets = sets;

        (uint256[] memory assets, uint256[] memory venues, address[] memory ruleSets, bytes[] memory listedRules) =
            harness.lists(abi.encode(init));

        assertEq(abi.encode(assets), abi.encode(_list(STOCK0, STOCK1, STOCK2)), "assets, one byte each");
        assertEq(abi.encode(venues), abi.encode(_list(SLIPSTREAM, ZEROX)), "venues");
        assertEq(abi.encode(ruleSets), abi.encode(_addresses(address(rules), sets[1].ruleSet)), "rule sets");
        assertEq(listedRules[0], sets[0].rules, "the first set's rules");
        assertEq(listedRules[1], hex"0102", "the second's");
    }

    function test_theAssetsTakeTwoBytesEachAndTheVenuesOne() public view {
        bytes memory packed = harness.pack(abi.encode(trader()));
        bytes memory rulesBytes = trader().ruleSets[0].rules;

        assertEq(packed.length, AgentConfig.HEADER + 3 * 2 + 1 + 22 + rulesBytes.length);
    }

    function test_theBindingsComeFirst() public view {
        bytes memory packed = harness.pack(abi.encode(trader()));

        bytes memory bindings = new bytes(AgentConfig.TERMS);
        for (uint256 i; i < bindings.length; ++i) {
            bindings[i] = packed[i];
        }
        assertEq(bindings, abi.encodePacked(AgentConfig.VERSION, AGENT, uint16(0), hook));
    }

    function test_theTermsHashLeavesOutWhoseAgentItIs() public {
        AgentConfig.Init memory other = trader();
        other.agent = keccak256("another agent");
        other.lane = 7;
        other.hook = makeAddr("another hook");

        assertEq(
            harness.termsHash(harness.pack(abi.encode(other))), harness.termsHash(harness.pack(abi.encode(trader())))
        );
    }

    function test_theTermsHashChangesWithAnyTerm() public view {
        AgentConfig.Init memory other = trader();
        other.dailyCash += 1;

        assertTrue(
            harness.termsHash(harness.pack(abi.encode(other))) != harness.termsHash(harness.pack(abi.encode(trader())))
        );
    }

    function test_64AssetsAreAccepted() public view {
        AgentConfig.Init memory init = trader();
        init.assets = new uint16[](64);
        for (uint256 i; i < 64; ++i) {
            init.assets[i] = uint16(300 + i);
        }
        init.tradable = type(uint64).max;

        bytes memory packed = harness.pack(abi.encode(init));

        assertEq(harness.assetAt(packed, 63), 363, "the last asset's index");
        assertEq(harness.tradable(packed), type(uint64).max, "every one tradable");
    }

    function test_anotherVersionIsRefused() public {
        AgentConfig.Init memory init = trader();
        init.version = 0xA1;
        assertRefused(init, abi.encodeWithSelector(AgentConfig.UnsupportedVersion.selector, 0xA1));
    }

    function test_anUnknownModeIsRefused() public {
        AgentConfig.Init memory init = trader();
        init.mode = 3;
        assertRefused(init, abi.encodeWithSelector(AgentConfig.InvalidMode.selector, 3));
    }

    function test_anUnknownScopeIsRefused() public {
        AgentConfig.Init memory init = trader();
        init.scope = 2;
        assertRefused(init, abi.encodeWithSelector(AgentConfig.InvalidScope.selector, 2));
    }

    function test_aLiveAgeOverThePausedAgeIsRefused() public {
        AgentConfig.Init memory init = trader();
        init.prices.liveAge = 81 hours;
        assertRefused(init, abi.encodeWithSelector(AgentConfig.InvalidPriceAges.selector));
    }

    function test_noPairsAreRefused() public {
        AgentConfig.Init memory init = trader();
        init.maxLegs = 0;
        assertRefused(init, abi.encodeWithSelector(AgentConfig.InvalidMaxLegs.selector, 0));
    }

    function test_morePairsThanTheGuardReadsAreRefused() public {
        AgentConfig.Init memory init = trader();
        init.maxLegs = 9;
        assertRefused(init, abi.encodeWithSelector(AgentConfig.InvalidMaxLegs.selector, 9));
    }

    function test_moreThan64AssetsAreRefused() public {
        AgentConfig.Init memory init = trader();
        init.assets = new uint16[](65);
        for (uint256 i; i < 65; ++i) {
            init.assets[i] = uint16(i);
        }
        assertRefused(init, abi.encodeWithSelector(AgentConfig.TooManyEntries.selector));
    }

    function test_assetsOutOfOrderAreRefused() public {
        AgentConfig.Init memory init = trader();
        (init.assets[1], init.assets[2]) = (STOCK2, STOCK1);
        assertRefused(init, abi.encodeWithSelector(AgentConfig.NotAscending.selector));
    }

    function test_anAssetListedTwiceIsRefused() public {
        AgentConfig.Init memory init = trader();
        init.assets[2] = STOCK1;
        assertRefused(init, abi.encodeWithSelector(AgentConfig.NotAscending.selector));
    }

    function test_aTradableBitPastTheAssetsIsRefused() public {
        AgentConfig.Init memory init = trader();
        init.tradable = 0x9;
        assertRefused(init, abi.encodeWithSelector(AgentConfig.InvalidTradable.selector, uint32(0x9)));
    }

    function test_aZeroRuleSetIsRefused() public {
        AgentConfig.Init memory init = trader();
        init.ruleSets[0].ruleSet = address(0);
        assertRefused(init, abi.encodeWithSelector(AgentConfig.InvalidRuleSet.selector, address(0)));
    }

    function test_aRuleSetListedTwiceIsRefused() public {
        AgentConfig.Init memory init = trader();
        AgentConfig.RuleSet[] memory sets = new AgentConfig.RuleSet[](2);
        (sets[0], sets[1]) = (init.ruleSets[0], init.ruleSets[0]);
        init.ruleSets = sets;
        assertRefused(init, abi.encodeWithSelector(AgentConfig.InvalidRuleSet.selector, address(rules)));
    }

    function assertRefused(AgentConfig.Init memory init, bytes memory expected) internal {
        vm.expectRevert(expected);
        harness.pack(abi.encode(init));
    }

    function _list(uint256 a, uint256 b, uint256 c) private pure returns (uint256[] memory list) {
        list = new uint256[](3);
        (list[0], list[1], list[2]) = (a, b, c);
    }

    function _list(uint256 a, uint256 b) private pure returns (uint256[] memory list) {
        list = new uint256[](2);
        (list[0], list[1]) = (a, b);
    }

    function _addresses(address a, address b) private pure returns (address[] memory list) {
        list = new address[](2);
        (list[0], list[1]) = (a, b);
    }
}
