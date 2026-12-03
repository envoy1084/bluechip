// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {IERC165} from "./IERC165.sol";
import {Outcome} from "./types/Outcome.sol";

/// @dev The rules judge the whole portfolio: the agent must be in the portfolio scope.
uint256 constant NEEDS_PORTFOLIO = 1;
/// @dev The rules value every asset the agent holds: each must be priced.
uint256 constant NEEDS_ALL_PRICED = 2;
/// @dev The rules value what the agent trades: each tradable asset must be priced.
uint256 constant NEEDS_TRADABLE_PRICED = 4;
/// @dev The rules bound what the agent loses to prices across operations (a ledger over time, not a share of each
/// trade, which an agent repeats as often as it likes): what an opaque venue needs, and what bounds a priced sale.
uint256 constant BOUNDS_LOSS = 1;
/// @dev The rules bound how much of each of the agent's assets moves in a day, in its own units: what bounds a sale
/// without a price.
uint256 constant BOUNDS_UNITS = 2;

/// @notice A set of rules an agent's operations must keep: `TradeGuard` hands it each operation's outcome after the
/// calls ran. Immutable and without an owner; an agent's configuration names the set and its rules' settings, signed
/// by the account's owner.
interface IRuleSet is IERC165 {
    /// @notice What an agent's assets look like to `validate`: for each, whether it's priced and tradable, and its
    /// catalog flags (`Catalog.CASH_LIKE`).
    struct AssetInfo {
        bool priced;
        bool tradable;
        uint8 flags;
    }

    /// @notice Checks `rules` (this set's encoding of the agent's rules and their settings) for an agent with `assets`,
    /// in `scope`, reverting on anything out of range. Returns what the rules need from the configuration (`NEEDS_*`
    /// bits, checked by `TradeGuard`) and what they bound (`BOUNDS_*`).
    function validate(bytes calldata rules, AssetInfo[] calldata assets, uint8 scope)
        external
        view
        returns (uint256 needs, uint256 bounds);

    /// @notice Judges one operation, reverting with the broken rule's own error. `key` is the agent under the session's
    /// multiplexer: a rule with state keys it by the caller, `key` and `account`, so no one else can write it.
    function check(bytes32 key, address account, bytes calldata rules, Outcome calldata outcome) external;

    /// @notice Fills this set's ledgers for `key` and `account` (under the caller, as `check` writes them) from those
    /// `from` kept for `fromKey` under `fromGuard`, the release the agent is moving from: each the larger of the two, so
    /// a move never loosens a limit, whatever `from` answers. `tokens` are the agent's assets, for ledgers kept per
    /// token. Called once, when the agent's execution slot is configured.
    function carry(
        bytes32 key,
        address account,
        bytes calldata rules,
        address from,
        address fromGuard,
        bytes32 fromKey,
        address[] calldata tokens
    ) external;
}
