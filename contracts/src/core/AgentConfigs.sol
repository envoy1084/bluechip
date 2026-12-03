// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {IAgentConfigs} from "../interfaces/IAgentConfigs.sol";
import {IERC165} from "../interfaces/IERC165.sol";
import {
    BOUNDS_LOSS,
    BOUNDS_UNITS,
    IRuleSet,
    NEEDS_ALL_PRICED,
    NEEDS_PORTFOLIO,
    NEEDS_TRADABLE_PRICED
} from "../interfaces/IRuleSet.sol";
import {Catalogs} from "./Catalogs.sol";
import {AgentConfig} from "./libraries/AgentConfig.sol";
import {Catalog} from "./libraries/Catalog.sol";
import {ConfigStore} from "./libraries/ConfigStore.sol";

/// @title AgentConfigs
/// @notice A module of `TradeGuard`: checks agents' configurations against their catalogs and rule sets, and stores
/// each once, content-addressed. The guard stores only the pointers this returns, so every configuration it reads was
/// checked here.
/// @dev Only this contract deploys at its content addresses (`ConfigStore`), and it deploys only checked bytes: bytes
/// already stored were checked against a catalog, adapters and rule sets that never change, so publishing them again
/// checks nothing. Execution-only (CREATE2), as configuring a session is an owner operation, never validation. No
/// owner, no state but the data contracts.
contract AgentConfigs is IAgentConfigs {
    /// @notice Where catalogs are published: a configuration may only point at one published there.
    Catalogs public immutable CATALOGS;

    error CatalogNotPublished(address catalog);
    /// @notice An agent's asset or venue index isn't in its catalog.
    error NotInCatalog(uint256 index);
    /// @notice A rule set needs what the configuration doesn't give it (`IRuleSet`'s `NEEDS_*` bits).
    error NeedsNotMet(address ruleSet, uint256 needs);
    /// @notice A venue's routes are opaque, and no rule set bounds what the agent loses across operations.
    error LossUnbounded();
    /// @notice The agent may sell, and no rule set bounds what its sales give away: a sale brings cash in, so the cash
    /// limits never count it.
    error SalesUnbounded();
    /// @notice A listed rule set doesn't say it is one (ERC-165).
    error NotARuleSet(address ruleSet);

    // Deployed only by `contracts deploy`, with `Catalogs`' address, the same on every network.
    // forge-lint: disable-next-line(missing-zero-check)
    constructor(Catalogs catalogs) {
        CATALOGS = catalogs;
    }

    /// @inheritdoc IAgentConfigs
    function publish(bytes calldata initData) external returns (address config) {
        (bytes memory packed, AgentConfig.Init memory init) = AgentConfig.pack(initData);
        bool stored;
        (config, stored) = ConfigStore.find(packed);
        if (stored) return config;
        _check(init);
        ConfigStore.write(packed);
    }

    /// @inheritdoc IAgentConfigs
    function carryOf(bytes calldata initData) external pure returns (AgentConfig.Carry memory) {
        return abi.decode(initData, (AgentConfig.Init)).carry;
    }

    /// @inheritdoc IAgentConfigs
    function termsOf(address config) external view returns (bytes32) {
        return AgentConfig.termsHash(ConfigStore.load(config));
    }

    /// @inheritdoc IAgentConfigs
    function addressOf(bytes calldata initData) external view returns (address config) {
        (bytes memory packed,) = AgentConfig.pack(initData);
        (config,) = ConfigStore.find(packed);
    }

    /// @dev The configuration's catalog is published, its indices are in it, its rule sets accept their rules and get
    /// what they need, an opaque venue comes with a rule bounding loss, and an agent that may sell with one bounding
    /// its sales.
    function _check(AgentConfig.Init memory init) private view {
        if (!CATALOGS.isCatalog(init.catalog)) revert CatalogNotPublished(init.catalog);
        Catalog.Header memory header = Catalog.header(init.catalog);

        IRuleSet.AssetInfo[] memory infos = new IRuleSet.AssetInfo[](init.assets.length);
        bool allPriced = true;
        bool tradablePriced = true;
        for (uint256 i; i < init.assets.length; ++i) {
            if (init.assets[i] >= header.assets) revert NotInCatalog(init.assets[i]);
            Catalog.Entry memory entry = Catalog.asset(init.catalog, init.assets[i]);
            bool priced = entry.kind != Catalog.UNPRICED;
            bool tradable = (init.tradable >> i) & 1 == 1;
            infos[i] = IRuleSet.AssetInfo(priced, tradable, entry.flags);
            if (!priced) {
                allPriced = false;
                if (tradable) tradablePriced = false;
            }
        }

        bool opaque = false;
        for (uint256 i; i < init.venues.length; ++i) {
            if (init.venues[i] >= header.venues) revert NotInCatalog(init.venues[i]);
            (,, bool venueOpaque,,) = Catalog.venue(init.catalog, header.assets, init.venues[i]);
            if (venueOpaque) opaque = true;
        }

        uint256 bounds = 0;
        for (uint256 i; i < init.ruleSets.length; ++i) {
            AgentConfig.RuleSet memory listed = init.ruleSets[i];
            if (!_isRuleSet(listed.ruleSet)) revert NotARuleSet(listed.ruleSet);
            (uint256 needs, uint256 setBounds) = IRuleSet(listed.ruleSet).validate(listed.rules, infos, init.scope);
            bool met = (needs & NEEDS_PORTFOLIO == 0 || init.scope == AgentConfig.PORTFOLIO)
                && (needs & NEEDS_ALL_PRICED == 0 || allPriced)
                && (needs & NEEDS_TRADABLE_PRICED == 0 || tradablePriced);
            if (!met) revert NeedsNotMet(listed.ruleSet, needs);
            bounds |= setBounds;
        }
        if (opaque && bounds & BOUNDS_LOSS == 0) revert LossUnbounded();
        // A move of an unpriced asset makes the outcome unpriced, which no loss rule judges: with one tradable, an
        // opaque route's loss would be bounded by the cash limits alone.
        if (opaque && !tradablePriced) revert LossUnbounded();
        // A sale or a switch spends no cash, so only a rule bounds it: units for any asset, or loss across operations
        // when every asset it can sell is priced.
        if (init.mode != AgentConfig.BUY) {
            bool bounded = bounds & BOUNDS_UNITS != 0 || (tradablePriced && bounds & BOUNDS_LOSS != 0);
            if (!bounded) revert SalesUnbounded();
        }
    }

    /// @dev Whether `ruleSet` answers ERC-165 for `IRuleSet`, read as a bare `staticcall` so a contract without the
    /// function (or no contract) is refused rather than reverting without a reason.
    function _isRuleSet(address ruleSet) private view returns (bool) {
        (bool ok, bytes memory result) =
            ruleSet.staticcall(abi.encodeCall(IERC165.supportsInterface, (type(IRuleSet).interfaceId)));
        return ok && result.length >= 32 && abi.decode(result, (uint256)) == 1;
    }
}
