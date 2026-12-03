// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {IERC165} from "./IERC165.sol";

/// @notice A venue adapter: reads one leg of an agent's operation (the calls that set a trade up, then the call to the
/// venue that makes it), so `TradeGuard` can check it without knowing the venue. Adapters are immutable, own nothing
/// and keep no storage: `TradeGuard` calls them during ERC-4337 validation, where only the account's storage may be
/// touched, and again before the calls run.
/// @dev `TradeGuard` splits an operation into legs by the agent's venues' targets: a call to one ends a leg, and the
/// calls since the previous leg are its setup (at most `TradeGuard.MAX_SETUP`, none sending value). An adapter accepts
/// a leg only when it can account for every one of those calls.
interface IVenue is IERC165 {
    /// @notice One call of a leg. It sends no value: the guard refuses any that does.
    struct Call {
        address target;
        bytes data;
    }

    /// @notice An allowance a leg's setup gives that the venue must use up: `query` called on `target` after the
    /// operation returns the amount still allowed as its first word, which must be 0 (Permit2's `allowance(account,
    /// token, spender)`, say).
    struct Allowance {
        address target;
        bytes query;
    }

    /// @notice What a leg trades: what the account pays (`amountIn` of `tokenIn`, all of it to the venue) and what it
    /// receives (`tokenOut`).
    struct Leg {
        address tokenIn;
        address tokenOut;
        uint256 amountIn;
    }

    /// @notice Settings a catalog gives this venue that it doesn't accept.
    error InvalidSettings();

    /// @notice Whether the venue's routes can't be read here, so its input could go anywhere the route sends it: an
    /// agent using it needs a rule that bounds what it loses across trades.
    function opaque() external view returns (bool);

    /// @notice Reverts with `InvalidSettings` unless `settings` are ones `read` reads for `target`. Called once,
    /// when a catalog listing the venue is published.
    function validateSettings(address target, bytes calldata settings) external view;

    /// @notice The leg `setup` and then `data` called on `target` make, for `account`, if the venue allows it: every
    /// setup call is one the venue needs (an exact approval of the input, say), and the trade pays `account`, asks a
    /// minimum out, takes no fee and gives no one else a claim on the input. `ok` false for anything else.
    function read(address target, Call[] calldata setup, bytes calldata data, address account, bytes calldata settings)
        external
        view
        returns (bool ok, Leg memory leg);

    /// @notice The allowances `setup`, of a leg `read` accepted, gives for `account` other than by ERC-20 `approve`:
    /// the guard checks every `approve` the operation makes itself, and asks this only of a leg whose setup makes
    /// another kind of call. Empty for a venue whose setup is only approvals.
    function allowances(address target, Call[] calldata setup, address account, bytes calldata settings)
        external
        view
        returns (Allowance[] memory);
}
