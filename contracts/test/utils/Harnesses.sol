// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {AgentConfig} from "../../src/core/libraries/AgentConfig.sol";
import {Catalog} from "../../src/core/libraries/Catalog.sol";
import {Moves} from "../../src/core/libraries/Moves.sol";
import {Prices} from "../../src/core/libraries/Prices.sol";
import {Value} from "../../src/core/libraries/Value.sol";
import {Outcome} from "../../src/interfaces/types/Outcome.sol";

/// @notice `Catalog`'s readers as external functions, over a published catalog.
contract CatalogHarness {
    function header(address catalog) external view returns (Catalog.Header memory) {
        return Catalog.header(catalog);
    }

    function feeSettings(address catalog) external view returns (bytes memory) {
        Catalog.Header memory header = Catalog.header(catalog);
        return Catalog.read(catalog, header.feeSettingsAt, header.feeSettingsLength);
    }

    function asset(address catalog, uint256 index) external view returns (Catalog.Entry memory) {
        return Catalog.asset(catalog, index);
    }

    function venue(address catalog, uint256 assetCount, uint256 index)
        external
        view
        returns (address adapter, address target, bool opaque, bytes memory settings)
    {
        uint256 settingsAt;
        uint256 length;
        (adapter, target, opaque, settingsAt, length) = Catalog.venue(catalog, assetCount, index);
        settings = Catalog.read(catalog, settingsAt, length);
    }
}

/// @notice `AgentConfig.pack` and its readers as external functions.
contract AgentConfigHarness {
    function pack(bytes calldata initData) external pure returns (bytes memory packed) {
        (packed,) = AgentConfig.pack(initData);
    }

    function termsHash(bytes memory packed) external pure returns (bytes32) {
        return AgentConfig.termsHash(packed);
    }

    function assetAt(bytes memory packed, uint256 i) external pure returns (uint256) {
        return AgentConfig.assetAt(packed, i);
    }

    function tradable(bytes memory packed) external pure returns (uint256) {
        return AgentConfig.tradable(packed);
    }

    function read(bytes calldata initData)
        external
        pure
        returns (
            uint8 mode,
            uint8 scope,
            AgentConfig.Prices memory prices,
            uint256 maxLegs,
            address catalog,
            address hook,
            bytes32 agent,
            uint256 tradable,
            uint256 maxCashIn,
            uint256 dailyCash
        )
    {
        (bytes memory packed,) = AgentConfig.pack(initData);
        return (
            AgentConfig.mode(packed),
            AgentConfig.scope(packed),
            AgentConfig.prices(packed),
            AgentConfig.maxLegs(packed),
            AgentConfig.catalog(packed),
            AgentConfig.hook(packed),
            AgentConfig.agent(packed),
            AgentConfig.tradable(packed),
            AgentConfig.maxCashIn(packed),
            AgentConfig.dailyCash(packed)
        );
    }

    function lane(bytes calldata initData) external pure returns (uint256) {
        (bytes memory packed,) = AgentConfig.pack(initData);
        return AgentConfig.lane(packed);
    }

    function lists(bytes calldata initData)
        external
        pure
        returns (uint256[] memory assets, uint256[] memory venues, address[] memory ruleSets, bytes[] memory rules)
    {
        (bytes memory packed,) = AgentConfig.pack(initData);
        assets = new uint256[](AgentConfig.assetCount(packed));
        for (uint256 i; i < assets.length; ++i) {
            assets[i] = AgentConfig.assetAt(packed, i);
        }
        venues = new uint256[](AgentConfig.venueCount(packed));
        for (uint256 i; i < venues.length; ++i) {
            venues[i] = AgentConfig.venueAt(packed, i);
        }
        uint256 count = AgentConfig.ruleSetCount(packed);
        ruleSets = new address[](count);
        rules = new bytes[](count);
        uint256 offset = AgentConfig.firstRuleSet(packed);
        for (uint256 i; i < count; ++i) {
            (address ruleSet, uint256 rulesAt, uint256 length, uint256 next) = AgentConfig.ruleSetAt(packed, offset);
            ruleSets[i] = ruleSet;
            rules[i] = new bytes(length);
            for (uint256 j; j < length; ++j) {
                rules[i][j] = packed[rulesAt + j];
            }
            offset = next;
        }
    }
}

/// @notice `Moves` and `Value` as external functions, so its reverts can be expected.
contract MovesHarness {
    function checkMoves(Moves.Input memory input) external pure returns (uint256 moved, bool priced) {
        return Moves.check(input);
    }

    function value(Moves.Input memory input, bool priced) external pure returns (Outcome memory) {
        return Value.outcomeOf(input, priced);
    }

    function needsPrice(Moves.Input memory input, Moves.Asset memory asset) external pure returns (bool) {
        return Moves.needsPrice(input, asset);
    }
}

/// @notice `Prices` as external functions, so its reverts can be expected.
contract PricesHarness {
    function read(Catalog.Entry memory entry, uint256 time) external view returns (uint256, uint256, bool) {
        return Prices.read(entry, time);
    }

    function checkSequencer(address feed, uint256 grace, uint256 time) external view {
        Prices.checkSequencer(feed, grace, time);
    }
}
