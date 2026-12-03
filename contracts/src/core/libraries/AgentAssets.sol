// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {AgentConfig} from "./AgentConfig.sol";
import {Catalog} from "./Catalog.sol";

/// @notice An agent's assets: its configuration, and its catalog's entries for them, copied in one read of the range
/// they span.
library AgentAssets {
    /// @dev The catalog's entries from its `first` index; `entryOf` is where the agent's `i`th asset's entry starts.
    struct Assets {
        bytes config;
        bytes table;
        uint256 first;
        uint256 count;
    }

    function load(bytes memory config, address catalog) internal view returns (Assets memory assets) {
        assets.config = config;
        assets.count = AgentConfig.assetCount(config);
        if (assets.count == 0) return assets;
        assets.first = AgentConfig.assetAt(config, 0);
        assets.table = Catalog.assets(catalog, assets.first, AgentConfig.assetAt(config, assets.count - 1));
    }

    /// @notice Where the agent's `i`th asset's entry starts in its table.
    function entryOf(Assets memory assets, uint256 i) internal pure returns (uint256) {
        return (AgentConfig.assetAt(assets.config, i) - assets.first) * Catalog.ASSET;
    }

    /// @notice The agent's assets the scope measures, a bit each: those it trades, or all of them in the portfolio
    /// scope.
    function measured(bytes memory config) internal pure returns (uint256) {
        if (AgentConfig.scope(config) == AgentConfig.PORTFOLIO) return (1 << AgentConfig.assetCount(config)) - 1;
        return AgentConfig.tradable(config);
    }

    /// @notice Whether `token` is one of the agent's tradable assets, and whether it's priced.
    function tradable(Assets memory assets, address token, uint256 tradableBits) internal pure returns (bool, bool) {
        for (uint256 i; i < assets.count; ++i) {
            uint256 entryAt = entryOf(assets, i);
            if (Catalog.tokenAt(assets.table, entryAt) != token) continue;
            return ((tradableBits >> i) & 1 == 1, Catalog.kindAt(assets.table, entryAt) != Catalog.UNPRICED);
        }
        return (false, false);
    }

    /// @notice Whether `token` is one of the agent's assets, tradable or not.
    function includes(Assets memory assets, address token) internal pure returns (bool) {
        for (uint256 i; i < assets.count; ++i) {
            if (Catalog.tokenAt(assets.table, entryOf(assets, i)) == token) return true;
        }
        return false;
    }
}
