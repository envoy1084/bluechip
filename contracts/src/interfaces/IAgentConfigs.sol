// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {AgentConfig} from "../core/libraries/AgentConfig.sol";

/// @title IAgentConfigs
/// @notice Where agents' configurations are checked and stored: once each, at the address its bytes determine.
interface IAgentConfigs {
    /// @notice Packs `initData` (`abi.encode(AgentConfig.Init)`), checks it against its catalog and rule sets, and
    /// stores it; returns the data contract holding it. Anyone may publish; publishing again stores nothing and
    /// returns the same address.
    function publish(bytes calldata initData) external returns (address config);

    /// @notice Where `initData`'s configuration is stored, or would be once published.
    function addressOf(bytes calldata initData) external view returns (address config);

    /// @notice The hash of a stored configuration's terms: everything but whose agent it is (its key, lane and hook).
    /// Two configurations with the same terms limit their agents the same way.
    function termsOf(address config) external view returns (bytes32);

    /// @notice Where an agent moving from an earlier release kept its ledgers, as `initData` says (`Init.carry`): all
    /// zero for a new agent.
    function carryOf(bytes calldata initData) external pure returns (AgentConfig.Carry memory);
}
