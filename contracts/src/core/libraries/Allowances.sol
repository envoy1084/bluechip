// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {UserOpCalls} from "namera/policies/lib/UserOpCalls.sol";

import {IVenue} from "../../interfaces/IVenue.sol";
import {ApproveCalls} from "./ApproveCalls.sol";
import {Catalog} from "./Catalog.sol";
import {Legs} from "./Legs.sol";
import {TokenReads} from "./TokenReads.sol";

/// @notice The allowances an operation gives, listed before its calls and required used up after them, so a setup can't
/// leave anyone able to take the agent's tokens later.
/// @dev Packed as the context carries them: each its target (20 bytes), its query's length (2) and its query.
library Allowances {
    /// @notice The operation left an allowance, read by `query` on `target` (an ERC-20's `allowance`, Permit2's): a
    /// venue took less than it was allowed.
    error AllowanceLeft(address target, bytes query);
    /// @notice A leg that passed validation can't be read before its calls run: its adapter answers differently, or
    /// lists an allowance whose query is over 65,535 bytes.
    error UnreadableLeg(uint256 call);

    /// @notice The allowances the operation gives, packed: every ERC-20 `approve` it makes, wherever it is, and those
    /// its legs' adapters list. Only a leg whose setup does more than approve can list any, so only such a leg's
    /// adapter is asked. A stock's allowances change only by the account's own `approve` (a smart account can't give
    /// `permit`'s ECDSA signatures). USDC's `permit` also takes ERC-1271 signatures: the agent's session may sign one
    /// only for Circle's paymaster, capped at a dollar (`packages/chain`'s sessions), so those allowances stay outside
    /// this check by design; widening what a session may sign widens the guard's trust boundary.
    function given(
        UserOpCalls.Call[] memory calls,
        uint256 start,
        bytes memory config,
        address catalog,
        Catalog.Header memory header,
        address account
    ) internal view returns (bytes memory packed) {
        uint256 others = 0;
        for (uint256 i = start; i < calls.length; ++i) {
            if (!ApproveCalls.isApprove(calls[i].data)) {
                ++others;
                continue;
            }
            packed = _pack(packed, calls[i].target, ApproveCalls.allowanceQuery(calls[i].data, account));
        }
        // Validation passed, so the last call is a venue's: with no other call that isn't an approval, the operation
        // is one leg set up by approvals only.
        if (others < 2) return packed;

        Legs.Venues memory venues = Legs.load(config, catalog, header.assets);
        bool needsAdapter = false;
        for (uint256 i = start; i < calls.length; ++i) {
            if (ApproveCalls.isApprove(calls[i].data)) continue;
            (bool isVenueCall, uint256 first) = Legs.venueOf(venues, calls[i].target);
            if (!isVenueCall) {
                needsAdapter = true;
                continue;
            }
            if (needsAdapter) packed = _packLeg(packed, venues, first, catalog, calls, start, i, account);
            needsAdapter = false;
            start = i + 1;
        }
    }

    /// @notice Reverts unless every allowance `packed` lists is used up.
    function requireUsedUp(bytes calldata packed) internal view {
        uint256 offset = 0;
        while (offset < packed.length) {
            address target = address(bytes20(packed[offset:offset + 20]));
            uint256 length = uint16(bytes2(packed[offset + 20:offset + 22]));
            bytes memory query = packed[offset + 22:offset + 22 + length];
            if (TokenReads.firstWord(target, query) != 0) revert AllowanceLeft(target, query);
            offset += 22 + length;
        }
    }

    /// @dev `packed` with the allowances the leg `calls[start:end]` set up and `calls[end]` makes gives beyond
    /// approvals, as the adapter that reads it lists them.
    function _packLeg(
        bytes memory packed,
        Legs.Venues memory venues,
        uint256 first,
        address catalog,
        UserOpCalls.Call[] memory calls,
        uint256 start,
        uint256 end,
        address account
    ) private view returns (bytes memory) {
        (bool found, uint256 venue, IVenue.Call[] memory setup,) =
            Legs.read(venues, first, catalog, calls, start, end, account);
        if (!found) revert UnreadableLeg(end);
        (address adapter, address target,, uint256 settingsAt, uint256 settingsLength) =
            Catalog.venueAt(venues.table, Legs.venueAt(venues, venue));
        IVenue.Allowance[] memory listed =
            IVenue(adapter).allowances(target, setup, account, Catalog.read(catalog, settingsAt, settingsLength));
        for (uint256 i; i < listed.length; ++i) {
            if (listed[i].query.length > type(uint16).max) revert UnreadableLeg(end);
            packed = _pack(packed, listed[i].target, listed[i].query);
        }
        return packed;
    }

    function _pack(bytes memory packed, address target, bytes memory query) private pure returns (bytes memory) {
        // A layout only `postCheck` reads back, never hashed; a query's length fits in 2 bytes (an ERC-20's is 68, an
        // adapter's is checked).
        // forge-lint: disable-next-line(unsafe-typecast, encode-packed-collision)
        return abi.encodePacked(packed, target, uint16(query.length), query);
    }
}
