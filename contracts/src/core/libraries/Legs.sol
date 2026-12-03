// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {UserOpCalls} from "namera/policies/lib/UserOpCalls.sol";

import {IVenue} from "../../interfaces/IVenue.sol";
import {AgentAssets} from "./AgentAssets.sol";
import {AgentConfig} from "./AgentConfig.sol";
import {ApproveCalls} from "./ApproveCalls.sol";
import {Catalog} from "./Catalog.sol";

/// @notice An operation's legs: each its setup calls and a call to one of the agent's venues, read by that venue's
/// adapter into what it trades.
library Legs {
    /// @notice The most calls that set up one leg before its call to the venue (approvals, Permit2's, ...).
    uint256 internal constant MAX_SETUP = 3;

    /// @dev An agent's venues: the catalog's entries for them copied in one read of the range they span, from the
    /// catalog's `first` index, and where the configuration lists their indices (`listAt`); `venueAt` is where the
    /// agent's `i`th venue's entry starts. Settings are read only when an adapter is asked.
    struct Venues {
        bytes config;
        bytes table;
        uint256 first;
        uint256 listAt;
        uint256 count;
    }

    /// @notice Whether the calls from `start` are legs the agent may make, and the cash their buys spend: no value, at
    /// most `MAX_SETUP` setup calls a leg and `maxLegs` legs, each read by its venue's adapter, its setup leaving the
    /// agent's tokens alone and its kind allowed (`checkKind`). Fails rather than reverts.
    function check(
        UserOpCalls.Call[] memory calls,
        uint256 start,
        bytes memory config,
        address catalog,
        Catalog.Header memory header,
        AgentAssets.Assets memory assets,
        address account
    ) internal view returns (bool, uint256 cashIn) {
        Venues memory venues = load(config, catalog, header.assets);
        uint256 legs = 0;
        uint256 maxLegs = AgentConfig.maxLegs(config);
        for (uint256 i = start; i < calls.length; ++i) {
            if (calls[i].value != 0) return (false, 0);
            // An approval only ever sets a leg up.
            bool isVenueCall = false;
            uint256 first = 0;
            if (!ApproveCalls.isApprove(calls[i].data)) (isVenueCall, first) = venueOf(venues, calls[i].target);
            if (!isVenueCall) {
                if (i - start == MAX_SETUP) return (false, 0);
                continue;
            }
            if (++legs > maxLegs) return (false, 0);

            (bool found, uint256 venue,, IVenue.Leg memory leg) = read(venues, first, catalog, calls, start, i, account);
            if (!found || !setupStaysOnInput(calls, start, i, leg.tokenIn, config, header, assets)) {
                return (false, 0);
            }
            (,, bool opaque,,) = Catalog.venueAt(venues.table, venueAt(venues, venue));
            (bool ok, uint256 legCash) = checkKind(config, header.cash.token, assets, leg, opaque);
            if (!ok) return (false, 0);
            start = i + 1;
            // An adapter's amounts are only as honest as the adapter: a sum that would overflow fails, as validation
            // must, rather than reverting.
            unchecked {
                uint256 sum = cashIn + legCash;
                if (sum < cashIn) return (false, 0);
                cashIn = sum;
            }
        }
        // Setup calls with no venue call after them.
        return (start == calls.length, cashIn);
    }

    function load(bytes memory config, address catalog, uint256 catalogAssets)
        internal
        view
        returns (Venues memory venues)
    {
        venues.config = config;
        venues.count = AgentConfig.venueCount(config);
        if (venues.count == 0) return venues;
        venues.listAt = AgentConfig.venueList(config);
        venues.first = AgentConfig.venueAt(config, 0);
        venues.table =
            Catalog.venues(catalog, catalogAssets, venues.first, AgentConfig.venueAt(config, venues.count - 1));
    }

    /// @notice Where the agent's `i`th venue's entry starts in its table: `AgentConfig.venueAt` without working out
    /// where the list is each time, as matching every call against every venue would.
    function venueAt(Venues memory venues, uint256 i) internal pure returns (uint256 entryAt) {
        bytes memory config = venues.config;
        uint256 position = venues.listAt + i;
        uint256 index;
        assembly ("memory-safe") {
            index := byte(0, mload(add(add(config, 0x20), position)))
        }
        // Indices ascend from `first` (checked when the configuration was packed).
        unchecked {
            entryAt = (index - venues.first) * Catalog.VENUE;
        }
    }

    /// @notice The first of the agent's venues whose target is `target`, if any: a call to one ends a leg.
    function venueOf(Venues memory venues, address target) internal pure returns (bool, uint256) {
        for (uint256 i; i < venues.count; ++i) {
            if (Catalog.targetAt(venues.table, venueAt(venues, i)) == target) return (true, i);
        }
        return (false, 0);
    }

    /// @notice The leg `calls[start:end]` set up and `calls[end]` makes, as the first of the agent's venues at that
    /// call's target (from the `first`th, the first there) whose adapter accepts it reads it, and that venue's position.
    function read(
        Venues memory venues,
        uint256 first,
        address catalog,
        UserOpCalls.Call[] memory calls,
        uint256 start,
        uint256 end,
        address account
    ) internal view returns (bool found, uint256 venue, IVenue.Call[] memory setup, IVenue.Leg memory leg) {
        setup = new IVenue.Call[](end - start);
        for (uint256 i; i < setup.length; ++i) {
            setup[i] = IVenue.Call(calls[start + i].target, calls[start + i].data);
        }

        UserOpCalls.Call memory venueCall = calls[end];
        for (uint256 i = first; i < venues.count; ++i) {
            (address adapter, address target,, uint256 settingsAt, uint256 settingsLength) =
                Catalog.venueAt(venues.table, venueAt(venues, i));
            if (target != venueCall.target) continue;
            bytes memory settings = Catalog.read(catalog, settingsAt, settingsLength);
            // An adapter that fails to read the leg refuses it, as any other venue's would.
            try IVenue(adapter).read(target, setup, venueCall.data, account, settings) returns (
                bool ok, IVenue.Leg memory readLeg
            ) {
                if (ok) return (true, i, setup, readLeg);
            } catch {}
        }
    }

    /// @notice Whether a leg's setup leaves the agent alone, whatever its adapter accepts: an ERC-20 approval is of
    /// the leg's input, and no other setup call is to cash, to one of the agent's assets, or to one of its plug-ins
    /// (its rule sets, its catalog's fee schedule, the price sources of its prices: those are updated only by the
    /// operation's leading calls). Any approval the venue doesn't use up fails after the calls, so a setup can't hand
    /// the input to anyone else.
    function setupStaysOnInput(
        UserOpCalls.Call[] memory calls,
        uint256 start,
        uint256 end,
        address tokenIn,
        bytes memory config,
        Catalog.Header memory header,
        AgentAssets.Assets memory assets
    ) internal pure returns (bool) {
        for (uint256 i = start; i < end; ++i) {
            address target = calls[i].target;
            if (ApproveCalls.isApprove(calls[i].data)) {
                if (target != tokenIn) return false;
            } else if (target == header.cash.token || _isAgents(target, config, header, assets)) {
                return false;
            }
        }
        return true;
    }

    /// @dev Whether `target` is one of the agent's assets or plug-ins.
    function _isAgents(
        address target,
        bytes memory config,
        Catalog.Header memory header,
        AgentAssets.Assets memory assets
    ) private pure returns (bool) {
        if (target == header.feeSchedule) return true;
        if (header.cash.kind == Catalog.SOURCE && target == header.cash.source) return true;
        for (uint256 i; i < assets.count; ++i) {
            uint256 entryAt = AgentAssets.entryOf(assets, i);
            if (Catalog.tokenAt(assets.table, entryAt) == target) return true;
            bool sourced = Catalog.kindAt(assets.table, entryAt) == Catalog.SOURCE;
            if (sourced && Catalog.sourceAt(assets.table, entryAt) == target) return true;
        }
        uint256 offset = AgentConfig.firstRuleSet(config);
        for (uint256 i; i < AgentConfig.ruleSetCount(config); ++i) {
            (address ruleSet,,, uint256 next) = AgentConfig.ruleSetAt(config, offset);
            if (ruleSet == target) return true;
            offset = next;
        }
        return false;
    }

    /// @notice A buy (cash to an asset), a sell (an asset to cash) or a switch (an asset to another, both priced), of
    /// tradable assets, allowed by the mode; an opaque venue only for priced assets, whose loss the rules can bound.
    /// Returns the cash a buy spends (0 for a sell or a switch).
    function checkKind(
        bytes memory config,
        address cash,
        AgentAssets.Assets memory assets,
        IVenue.Leg memory leg,
        bool opaque
    ) internal pure returns (bool ok, uint256 cashIn) {
        uint256 tradable = AgentConfig.tradable(config);
        uint8 mode = AgentConfig.mode(config);
        (bool inIsAsset, bool inPriced) = AgentAssets.tradable(assets, leg.tokenIn, tradable);
        (bool outIsAsset, bool outPriced) = AgentAssets.tradable(assets, leg.tokenOut, tradable);

        if (leg.tokenIn == cash && outIsAsset) {
            if (mode == AgentConfig.SELL || (opaque && !outPriced)) return (false, 0);
            return (true, leg.amountIn);
        }
        if (inIsAsset && leg.tokenOut == cash) return (mode != AgentConfig.BUY && !(opaque && !inPriced), 0);
        if (inIsAsset && outIsAsset) return (mode == AgentConfig.BOTH && inPriced && outPriced, 0);
        return (false, 0);
    }
}
