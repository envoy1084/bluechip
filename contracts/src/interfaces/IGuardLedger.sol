// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

/// @title IGuardLedger
/// @notice What a release's guard says an agent spent: read once by a later release's guard when the agent moves to it,
/// so the move never gives the agent a fresh day.
interface IGuardLedger {
    /// @notice What `account`'s agent has spent in cash on the UTC day containing `time`, as `hook` charged it.
    function spent(bytes32 agent, address hook, address account, uint256 time) external view returns (uint256);
}
