// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {ERC4337} from "solady/accounts/ERC4337.sol";

import {IExecutionPolicy} from "namera/hooks/interfaces/IExecutionPolicy.sol";
import {IPolicy, IUserOpPolicy} from "namera/policies/interfaces/IPolicy.sol";
import {VALIDATION_FAILED, VALIDATION_SUCCESS} from "namera/policies/lib/PolicyBase.sol";
import {PolicyStorage} from "namera/policies/lib/PolicyStorage.sol";
import {UserOpCalls} from "namera/policies/lib/UserOpCalls.sol";

import {IFeeSchedule} from "../interfaces/IFeeSchedule.sol";
import {IPriceSource} from "../interfaces/IPriceSource.sol";
import {
    BOUNDS_LOSS,
    BOUNDS_UNITS,
    IRuleSet,
    NEEDS_ALL_PRICED,
    NEEDS_PORTFOLIO,
    NEEDS_TRADABLE_PRICED
} from "../interfaces/IRuleSet.sol";
import {IVenue} from "../interfaces/IVenue.sol";
import {Outcome} from "../interfaces/types/Outcome.sol";
import {Catalogs} from "./Catalogs.sol";
import {AgentConfig} from "./libraries/AgentConfig.sol";
import {ApproveCalls} from "./libraries/ApproveCalls.sol";
import {Catalog} from "./libraries/Catalog.sol";
import {ConfigStore} from "./libraries/ConfigStore.sol";
import {Fees} from "./libraries/Fees.sol";
import {Judge} from "./libraries/Judge.sol";
import {Prices} from "./libraries/Prices.sol";
import {TokenReads} from "./libraries/TokenReads.sol";
import {TradeMath} from "./libraries/TradeMath.sol";

/// @title TradeGuard
/// @notice bluechip's policy for an agent's session, in both of its slots: Smart Sessions' user operation policy
/// (validation) and `SessionHook`'s execution policy (around the calls). An agent may only trade its assets against
/// its catalog's cash or each other, in legs its venues' adapters read, every output paid to the account and every
/// allowance used up, within the most cash per operation and per UTC day; after the calls, the guard
/// measures what moved, values it when every asset that moved is priced, and runs the agent's rule sets. An operation
/// may end by paying bluechip's fee in cash, to the catalog's fee schedule's recipient, within what that schedule and
/// `MAX_FEE_BPS` allow; the rules judge the trade without it, the cash limits charge it.
/// @dev Everything that varies is outside this contract: a catalog (published once in `Catalogs`) lists a chain's
/// cash, assets, prices and venues; venue adapters read legs (a venue's setup calls and its trade); price sources price
/// what Chainlink doesn't; rule sets judge outcomes. An agent's configuration (`AgentConfig`, signed by the account's owner when the agent is
/// locked: no admin key) pins all of them by address. Configurations are content-addressed (`ConfigStore`), as
/// catalogs are by `Catalogs`: deploying one is execution-only, so sessions are configured by owner operations, never in enable
/// mode; validation only reads them.
///
/// Both slots read the same stored configuration, so what validation allows and what the guard measures can't
/// disagree. The execution checks run only through `SessionHook`: a session that lists this guard must list
/// `SessionHook` with it, running the guard (`packages/chain` compiles every agent's session so). State is mappings whose innermost key is the account (associated with it under ERC-7562): the
/// configuration pointers, and each agent's daily cash ledger, keyed by the agent under the hook that writes it, so no
/// other caller of `postCheck` can charge it.
contract TradeGuard is IUserOpPolicy, IExecutionPolicy {
    /// @notice One UTC day: the daily cash budget's period.
    uint256 public constant DAY = 1 days;

    /// @notice The most calls that set up one leg before its call to the venue (approvals, Permit2's, ...).
    uint256 public constant MAX_SETUP = 3;

    /// @notice The most any fee may be, in basis points of what the operation traded, whatever its schedule allows.
    uint256 public constant MAX_FEE_BPS = Fees.MAX_BPS;

    /// @dev ERC-20 `transfer(address,uint256)`: the fee call's selector.
    bytes4 internal constant TRANSFER = 0xa9059cbb;

    /// @dev An agent's assets: its configuration, and the catalog's entries for them copied in one read of the range
    /// they span, from the catalog's `first` index; `_at` is where the agent's `i`th asset's entry starts.
    struct Assets {
        bytes config;
        bytes table;
        uint256 first;
        uint256 count;
    }

    /// @dev An agent's venues, as `Assets` holds its assets: the catalog's entries for them copied in one read of the
    /// range they span, from the catalog's `first` index, and where the configuration lists their indices (`listAt`);
    /// `_venueAt` is where the agent's `i`th venue's entry starts. Settings are read only when an adapter is asked.
    struct Venues {
        bytes config;
        bytes table;
        uint256 first;
        uint256 listAt;
        uint256 count;
    }

    /// @dev Each session's configuration, per account.
    mapping(bytes32 key => mapping(address account => address pointer)) internal $configs;
    /// @dev Each agent's cash spent in its latest charged day, per account: `day << 128 | spent`.
    mapping(bytes32 key => mapping(address account => uint256 word)) internal $spent;

    /// @notice Where catalogs are published: an agent may only point at one published there.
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
    /// @notice The operation left an allowance, read by `query` on `target` (an ERC-20's `allowance`, Permit2's): a
    /// venue took less than it was allowed.
    error AllowanceLeft(address target, bytes query);
    /// @notice A leg that passed validation can't be read before its calls run: its adapter answers differently, or
    /// lists an allowance whose query is over 65,535 bytes.
    error UnreadableLeg(uint256 call);
    /// @notice Cash left the account and no asset moved: a route paid someone else.
    error CashWithoutAsset();
    /// @notice The agent spent more cash today than its daily budget.
    error OverDailyCash();
    /// @notice One operation spent more cash than the agent's most per operation.
    error OverMaxCash();
    /// @notice The operation paid a fee over what its catalog's fee schedule allows, or over `MAX_FEE_BPS` of what it
    /// traded.
    error OverFee();

    // Deployed only by `contracts deploy`, with `Catalogs`' address, the same on every network.
    // forge-lint: disable-next-line(missing-zero-check)
    constructor(Catalogs catalogs) {
        CATALOGS = catalogs;
    }

    /// @inheritdoc IPolicy
    function supportsInterface(bytes4 interfaceId) external pure returns (bool) {
        return interfaceId == type(IUserOpPolicy).interfaceId || interfaceId == type(IExecutionPolicy).interfaceId
            || interfaceId == type(IPolicy).interfaceId || interfaceId == 0x01ffc9a7;
    }

    // ---------------------------------------------------------------------------------------------
    // Catalogs and configurations
    // ---------------------------------------------------------------------------------------------

    /// @inheritdoc IPolicy
    /// @dev `initData` is `abi.encode(AgentConfig.Init)`, checked against its catalog and its rule sets. Both slots
    /// are initialized with the same configuration, which is stored once.
    function initializeWithMultiplexer(address account, bytes32 configId, bytes calldata initData) external {
        (bytes memory packed, AgentConfig.Init memory init) = AgentConfig.pack(initData);
        (address pointer, bool stored) = ConfigStore.find(packed);
        // Only this contract deploys at its content addresses, and it stores a configuration only once checked here:
        // bytes already stored were checked, against a catalog, adapters and rule sets that never change, so the other
        // slot and an unchanged renewal skip it.
        if (!stored) {
            _checkAgainstCatalog(init);
            ConfigStore.write(packed);
        }
        $configs[PolicyStorage.configKey(configId, msg.sender)][account] = pointer;
        // The calls before are views (the catalog, its adapters, the rule sets' `validate`) and a data contract's
        // deployment, which runs no code: nothing can re-enter.
        // forge-lint: disable-next-line(reentrancy-events)
        emit PolicySet(configId, msg.sender, account);
    }

    /// @notice The data contract holding the configuration `id` that `multiplexer` set for `account`, or 0.
    function configOf(bytes32 id, address multiplexer, address account) external view returns (address) {
        return $configs[PolicyStorage.configKey(id, multiplexer)][account];
    }

    /// @notice What `account`'s agent has spent in cash on the UTC day containing `time`, as `hook` charged it.
    function spent(bytes32 agent, address hook, address account, uint256 time) external view returns (uint256) {
        uint256 word = $spent[PolicyStorage.configKey(agent, hook)][account];
        // The low half of a ledger word is the amount.
        // forge-lint: disable-next-line(unsafe-typecast)
        return word >> 128 == time / DAY ? uint128(word) : 0;
    }

    // ---------------------------------------------------------------------------------------------
    // Validation
    // ---------------------------------------------------------------------------------------------

    /// @inheritdoc IUserOpPolicy
    /// @dev The operation's nonce key ends with the agent's lane. The calls: price updates for the agent's sourced assets
    /// first (no value, `IPriceSource.update`), then legs, each its setup calls and a call to one of the agent's venues,
    /// read by that venue's adapter, then at most one fee call (`_takeFee`). Anything else fails. Fails rather than
    /// reverts, so the bundler drops it at no cost.
    function checkUserOpPolicy(bytes32 id, ERC4337.PackedUserOperation calldata userOp)
        external
        view
        returns (uint256)
    {
        address account = userOp.sender;
        bytes memory config = _config(id, msg.sender, account);
        // The EntryPoint's nonce is `key << 64 | sequence`, and Kernel's key ends with the two bytes of the lane: the
        // signed nonce says which agent's sequence the operation takes, so one agent can't spend another's.
        // forge-lint: disable-next-line(unsafe-typecast)
        if (uint16(userOp.nonce >> 64) != AgentConfig.lane(config)) return VALIDATION_FAILED;
        address catalog = AgentConfig.catalog(config);
        Catalog.Header memory header = Catalog.header(catalog);
        Assets memory assets = _assets(config, catalog);
        Venues memory venues = _venues(config, catalog, header.assets);

        UserOpCalls.Call[] memory calls = UserOpCalls.decode(userOp.callData, account);
        // The fee is cash out like a buy's: it counts toward the most per operation and the day.
        uint256 total = _takeFee(calls, header, userOp.callData, account);
        if (total > AgentConfig.maxCashIn(config)) return VALIDATION_FAILED;
        address cashSource = _cashSource(header);
        uint256 start = 0;
        while (start < calls.length && _isUpdate(calls[start], assets, cashSource)) ++start;
        // At most one update per price the agent reads: each asset's, and cash's when a source prices it.
        uint256 updatable = cashSource == address(0) ? assets.count : assets.count + 1;
        if (start > updatable || start == calls.length) return VALIDATION_FAILED;

        uint256 legs = 0;
        uint256 maxLegs = AgentConfig.maxLegs(config);
        for (uint256 i = start; i < calls.length; ++i) {
            if (calls[i].value != 0) return VALIDATION_FAILED;
            // An approval only ever sets a leg up.
            bool isVenueCall = false;
            uint256 first = 0;
            if (!ApproveCalls.isApprove(calls[i].data)) (isVenueCall, first) = _venueOf(venues, calls[i].target);
            if (!isVenueCall) {
                if (i - start == MAX_SETUP) return VALIDATION_FAILED;
                continue;
            }
            if (++legs > maxLegs) return VALIDATION_FAILED;

            (bool found, uint256 venue,, IVenue.Leg memory leg) =
                _read(venues, first, catalog, calls, start, i, account);
            if (!found || !_setupStaysOnInput(calls, start, i, leg.tokenIn, header.cash.token, assets)) {
                return VALIDATION_FAILED;
            }
            (,, bool opaque,,) = Catalog.venueAt(venues.table, _venueAt(venues, venue));
            (bool ok, uint256 cashIn) = _checkKind(config, header.cash.token, assets, leg, opaque);
            if (!ok) return VALIDATION_FAILED;
            start = i + 1;
            total += cashIn;
        }
        // Setup calls with no venue call after them.
        if (start != calls.length) return VALIDATION_FAILED;

        // The legs' buys, as their adapters read them: what the operation means to spend. An opaque route may buy other
        // assets than it names, so execution checks the cash that actually left against the same limits.
        if (total > AgentConfig.maxCashIn(config)) return VALIDATION_FAILED;
        return _withinDailyCash(config, userOp, total) ? VALIDATION_SUCCESS : VALIDATION_FAILED;
    }

    // ---------------------------------------------------------------------------------------------
    // Execution
    // ---------------------------------------------------------------------------------------------

    /// @inheritdoc IExecutionPolicy
    /// @dev The context: the configuration's pointer (20 bytes), the fee the operation pays (a word), a word per balance
    /// before the calls (cash, then each of the agent's assets; 0 for one the scope doesn't measure), then the
    /// allowances to check after them, each its target (20 bytes), its query's length (2) and its query.
    function preCheck(bytes32 id, address account, bytes calldata execData)
        external
        view
        returns (bytes memory context)
    {
        address pointer = _pointer(id, msg.sender, account);
        bytes memory config = ConfigStore.load(pointer);
        address catalog = AgentConfig.catalog(config);
        Catalog.Header memory header = Catalog.header(catalog);
        Assets memory assets = _assets(config, catalog);

        uint256 measured = _measured(config);
        uint256[] memory balances = new uint256[](assets.count + 1);
        balances[0] = TokenReads.balanceOf(header.cash.token, account);
        for (uint256 i; i < assets.count; ++i) {
            if ((measured >> i) & 1 == 0) continue;
            balances[i + 1] = TokenReads.balanceOf(Catalog.tokenAt(assets.table, _at(assets, i)), account);
        }

        UserOpCalls.Call[] memory calls = UserOpCalls.decode(execData, account);
        uint256 fee = _takeFee(calls, header, execData, account);
        bytes memory allowances = _allowances(config, catalog, header, assets, calls, account);
        // A layout only `postCheck` reads back, never hashed for its parts.
        // forge-lint: disable-next-line(encode-packed-collision)
        return abi.encodePacked(pointer, fee, balances, allowances);
    }

    /// @inheritdoc IExecutionPolicy
    function postCheck(bytes32, address account, bytes calldata context) external {
        bytes memory config = ConfigStore.load(address(bytes20(context[:20])));
        address catalog = AgentConfig.catalog(config);
        Catalog.Header memory header = Catalog.header(catalog);
        Assets memory assets = _assets(config, catalog);
        uint256 allowancesAt = 52 + 32 * (assets.count + 1);

        _checkAllowances(context[allowancesAt:]);

        uint256 fee = _word(context[20:52], 0);
        Judge.Input memory input = _measure(config, header, assets, context[52:allowancesAt], account);
        uint256 cashAfter = input.cashAfter;
        // The rules judge the trade, never the fee: cash as it would be without it. The fee call is exactly a cash
        // transfer that reverts the operation if it fails (`_takeFee`), so it moved exactly this much.
        input.cashAfter = cashAfter + fee;
        (uint256 moved, bool priced) = Judge.checkMoves(input);
        // An operation that moved no asset has nothing for the rules to judge, unless cash left: no agent operation
        // pays out cash for nothing (gas paid in cash is the paymaster's, after the operation; a fee only with a
        // trade), so a route that did, through a venue validation can't read inside, is refused here.
        if (moved == 0) {
            if (cashAfter < input.cashBefore) revert CashWithoutAsset();
            return;
        }

        bytes32 key = PolicyStorage.configKey(AgentConfig.agent(config), msg.sender);
        if (cashAfter < input.cashBefore) {
            _chargeDailyCash(config, key, account, input.cashBefore - cashAfter, input.time);
        }
        if (priced) _price(header, assets, input);
        Outcome memory outcome = Judge.value(input, priced);
        if (fee != 0) _checkFee(catalog, header, outcome, fee);
        _runRuleSets(config, key, account, outcome);
    }

    // ---------------------------------------------------------------------------------------------
    // Internal: configuration
    // ---------------------------------------------------------------------------------------------

    /// @dev The configuration's catalog is published, its indices are in it, its rule sets accept their rules and get
    /// what they need, and an opaque venue comes with a rule bounding loss.
    function _checkAgainstCatalog(AgentConfig.Init memory init) private view {
        if (!CATALOGS.isCatalog(init.catalog)) revert CatalogNotPublished(init.catalog);
        Catalog.Header memory header = Catalog.header(init.catalog);

        IRuleSet.AssetInfo[] memory infos = new IRuleSet.AssetInfo[](init.assets.length);
        bool allPriced = true;
        bool tradablePriced = true;
        for (uint256 i; i < init.assets.length; ++i) {
            if (init.assets[i] >= header.assets) revert NotInCatalog(init.assets[i]);
            bool priced = Catalog.asset(init.catalog, init.assets[i]).kind != Catalog.UNPRICED;
            bool tradable = (init.tradable >> i) & 1 == 1;
            infos[i] = IRuleSet.AssetInfo(priced, tradable);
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
            (uint256 needs, uint256 setBounds) = IRuleSet(listed.ruleSet).validate(listed.rules, infos, init.scope);
            bool met = (needs & NEEDS_PORTFOLIO == 0 || init.scope == AgentConfig.PORTFOLIO)
                && (needs & NEEDS_ALL_PRICED == 0 || allPriced)
                && (needs & NEEDS_TRADABLE_PRICED == 0 || tradablePriced);
            if (!met) revert NeedsNotMet(listed.ruleSet, needs);
            bounds |= setBounds;
        }
        if (opaque && bounds & BOUNDS_LOSS == 0) revert LossUnbounded();
        // A sale or a switch spends no cash, so only a rule bounds it: units for any asset, or loss across operations
        // when every asset it can sell is priced.
        if (init.mode != AgentConfig.BUY) {
            bool bounded = bounds & BOUNDS_UNITS != 0 || (tradablePriced && bounds & BOUNDS_LOSS != 0);
            if (!bounded) revert SalesUnbounded();
        }
    }

    function _pointer(bytes32 id, address multiplexer, address account) private view returns (address pointer) {
        pointer = $configs[PolicyStorage.configKey(id, multiplexer)][account];
        if (pointer == address(0)) revert PolicyNotInitialized(id, multiplexer, account);
    }

    function _config(bytes32 id, address multiplexer, address account) private view returns (bytes memory) {
        return ConfigStore.load(_pointer(id, multiplexer, account));
    }

    function _assets(bytes memory config, address catalog) private view returns (Assets memory assets) {
        assets.config = config;
        assets.count = AgentConfig.assetCount(config);
        if (assets.count == 0) return assets;
        assets.first = AgentConfig.assetAt(config, 0);
        assets.table = Catalog.assets(catalog, assets.first, AgentConfig.assetAt(config, assets.count - 1));
    }

    /// @dev Where the agent's `i`th asset's entry starts in its table.
    function _at(Assets memory assets, uint256 i) private pure returns (uint256) {
        return (AgentConfig.assetAt(assets.config, i) - assets.first) * Catalog.ASSET;
    }

    /// @dev The agent's assets the scope measures, a bit each: those it trades, or all of them in the portfolio scope.
    function _measured(bytes memory config) private pure returns (uint256) {
        if (AgentConfig.scope(config) == AgentConfig.PORTFOLIO) return (1 << AgentConfig.assetCount(config)) - 1;
        return AgentConfig.tradable(config);
    }

    // ---------------------------------------------------------------------------------------------
    // Internal: validation
    // ---------------------------------------------------------------------------------------------

    /// @dev The fee the operation pays, when its last call pays it: no value, exactly `cash.transfer(recipient,
    /// amount)` to the catalog's fee recipient (never the account), in a batch whose failing calls revert it (ERC-7579's
    /// default exec type: a `try` batch could skip the transfer and still have it added back). That call is cut from
    /// `calls`, so the legs are read without it; with no leg before it, nothing is left and the operation fails. 0, and
    /// `calls` as they were, otherwise: a transfer anywhere else is a setup call to cash, which fails validation.
    function _takeFee(
        UserOpCalls.Call[] memory calls,
        Catalog.Header memory header,
        bytes calldata callData,
        address account
    ) private pure returns (uint256 fee) {
        uint256 count = calls.length;
        address recipient = header.feeRecipient;
        if (count == 0 || recipient == address(0) || recipient == account) return 0;
        UserOpCalls.Call memory last = calls[count - 1];
        bytes memory data = last.data;
        if (last.target != header.cash.token || last.value != 0 || data.length != 68 || _selector(data) != TRANSFER) {
            return 0;
        }
        uint256 to;
        assembly ("memory-safe") {
            to := mload(add(data, 0x24))
            fee := mload(add(data, 0x44))
        }
        if (to != uint256(uint160(recipient)) || !_revertsOnFailure(callData)) return 0;
        assembly ("memory-safe") {
            mstore(calls, sub(count, 1))
        }
    }

    /// @dev Whether `callData` is an ERC-7579 `execute` (inside Kernel's `executeUserOp` or not) in the default exec
    /// type, where a failing call reverts the whole operation: the mode's second byte is 0.
    function _revertsOnFailure(bytes calldata callData) private pure returns (bool) {
        if (callData.length >= 4 && bytes4(callData[:4]) == UserOpCalls.EXECUTE_USER_OP) callData = callData[4:];
        return callData.length >= 36 && bytes4(callData[:4]) == UserOpCalls.EXECUTE && callData[5] == 0x00;
    }

    /// @dev The source of the catalog's cash price, when cash is priced by one; 0 otherwise.
    function _cashSource(Catalog.Header memory header) private pure returns (address) {
        return header.cash.kind == Catalog.SOURCE ? header.cash.source : address(0);
    }

    /// @dev A price update: no value, `IPriceSource.update`, to the source of cash's price or of one of the agent's
    /// sourced assets.
    function _isUpdate(UserOpCalls.Call memory call, Assets memory assets, address cashSource)
        private
        pure
        returns (bool)
    {
        if (call.value != 0 || call.data.length < 4 || _selector(call.data) != IPriceSource.update.selector) {
            return false;
        }
        if (cashSource != address(0) && call.target == cashSource) return true;
        for (uint256 i; i < assets.count; ++i) {
            uint256 entryAt = _at(assets, i);
            if (
                Catalog.kindAt(assets.table, entryAt) == Catalog.SOURCE
                    && Catalog.sourceAt(assets.table, entryAt) == call.target
            ) {
                return true;
            }
        }
        return false;
    }

    function _venues(bytes memory config, address catalog, uint256 catalogAssets)
        private
        view
        returns (Venues memory venues)
    {
        venues.config = config;
        venues.count = AgentConfig.venueCount(config);
        if (venues.count == 0) return venues;
        venues.listAt = AgentConfig.HEADER + AgentConfig.assetCount(config);
        venues.first = AgentConfig.venueAt(config, 0);
        venues.table =
            Catalog.venues(catalog, catalogAssets, venues.first, AgentConfig.venueAt(config, venues.count - 1));
    }

    /// @dev Where the agent's `i`th venue's entry starts in its table: `AgentConfig.venueAt` without working out where
    /// the list is each time, as matching every call against every venue would.
    function _venueAt(Venues memory venues, uint256 i) private pure returns (uint256 entryAt) {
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

    /// @dev The first of the agent's venues whose target is `target`, if any: a call to one ends a leg.
    function _venueOf(Venues memory venues, address target) private pure returns (bool, uint256) {
        for (uint256 i; i < venues.count; ++i) {
            if (Catalog.targetAt(venues.table, _venueAt(venues, i)) == target) return (true, i);
        }
        return (false, 0);
    }

    /// @dev The leg `calls[start:end]` set up and `calls[end]` makes, as the first of the agent's venues at that call's
    /// target (from the `first`th, the first there) whose adapter accepts it reads it, and that venue's position.
    function _read(
        Venues memory venues,
        uint256 first,
        address catalog,
        UserOpCalls.Call[] memory calls,
        uint256 start,
        uint256 end,
        address account
    ) private view returns (bool found, uint256 venue, IVenue.Call[] memory setup, IVenue.Leg memory leg) {
        setup = new IVenue.Call[](end - start);
        for (uint256 i; i < setup.length; ++i) {
            setup[i] = IVenue.Call(calls[start + i].target, calls[start + i].data);
        }

        UserOpCalls.Call memory venueCall = calls[end];
        for (uint256 i = first; i < venues.count; ++i) {
            (address adapter, address target,, uint256 settingsAt, uint256 settingsLength) =
                Catalog.venueAt(venues.table, _venueAt(venues, i));
            if (target != venueCall.target) continue;
            bytes memory settings = Catalog.read(catalog, settingsAt, settingsLength);
            // An adapter that fails to read the leg refuses it, as any other venue's would.
            try IVenue(adapter).read(target, setup, venueCall.data, account, settings) returns (
                bool ok, IVenue.Leg memory read
            ) {
                if (ok) return (true, i, setup, read);
            } catch {}
        }
    }

    /// @dev Whether a leg's setup leaves the agent's tokens alone, whatever its adapter accepts: an ERC-20 approval is
    /// of the leg's input, and no other setup call is to cash or to one of the agent's assets. Any approval the venue
    /// doesn't use up fails after the calls, so a setup can't hand the input to anyone else.
    function _setupStaysOnInput(
        UserOpCalls.Call[] memory calls,
        uint256 start,
        uint256 end,
        address tokenIn,
        address cash,
        Assets memory assets
    ) private pure returns (bool) {
        for (uint256 i = start; i < end; ++i) {
            address target = calls[i].target;
            if (ApproveCalls.isApprove(calls[i].data)) {
                if (target != tokenIn) return false;
            } else if (target == cash || _isAsset(assets, target)) {
                return false;
            }
        }
        return true;
    }

    /// @dev A buy (cash to an asset), a sell (an asset to cash) or a switch (an asset to another, both priced), of
    /// tradable assets, allowed by the mode; an opaque venue only for priced assets, whose loss the rules can bound.
    /// Returns the cash a buy spends (0 for a sell or a switch).
    function _checkKind(bytes memory config, address cash, Assets memory assets, IVenue.Leg memory leg, bool opaque)
        private
        pure
        returns (bool ok, uint256 cashIn)
    {
        uint256 tradable = AgentConfig.tradable(config);
        uint8 mode = AgentConfig.mode(config);
        (bool inIsAsset, bool inPriced) = _tradableAsset(assets, leg.tokenIn, tradable);
        (bool outIsAsset, bool outPriced) = _tradableAsset(assets, leg.tokenOut, tradable);

        if (leg.tokenIn == cash && outIsAsset) {
            if (mode == AgentConfig.SELL || (opaque && !outPriced)) return (false, 0);
            return (true, leg.amountIn);
        }
        if (inIsAsset && leg.tokenOut == cash) return (mode != AgentConfig.BUY && !(opaque && !inPriced), 0);
        if (inIsAsset && outIsAsset) return (mode == AgentConfig.BOTH && inPriced && outPriced, 0);
        return (false, 0);
    }

    /// @dev Whether the operation's buys fit what's left of the agent's day, read from the hook's ledger. Only when the
    /// operation states its time (validation can't read the clock); the guard charges the day in execution anyway.
    function _withinDailyCash(bytes memory config, ERC4337.PackedUserOperation calldata userOp, uint256 buys)
        private
        view
        returns (bool)
    {
        if (buys == 0) return true;
        (bool hasTime, uint256 time) = UserOpCalls.timestamp(userOp.callData);
        if (!hasTime) return true;
        bytes32 key = PolicyStorage.configKey(AgentConfig.agent(config), AgentConfig.hook(config));
        uint256 word = $spent[key][userOp.sender];
        // The low half of a ledger word is the amount.
        // forge-lint: disable-next-line(unsafe-typecast)
        uint256 used = word >> 128 == time / DAY ? uint128(word) : 0;
        return used + buys <= AgentConfig.dailyCash(config);
    }

    // ---------------------------------------------------------------------------------------------
    // Internal: execution
    // ---------------------------------------------------------------------------------------------

    /// @dev The balances after the calls against those before (a word each, as the context packs them), for `Judge`.
    function _measure(
        bytes memory config,
        Catalog.Header memory header,
        Assets memory assets,
        bytes calldata balancesBefore,
        address account
    ) private view returns (Judge.Input memory input) {
        input.mode = AgentConfig.mode(config);
        input.prices = AgentConfig.prices(config);
        input.portfolio = AgentConfig.scope(config) == AgentConfig.PORTFOLIO;
        input.cashBefore = _word(balancesBefore, 0);
        input.cashAfter = TokenReads.balanceOf(header.cash.token, account);
        input.cashDecimals = header.cash.decimals;
        input.time = block.timestamp;

        uint256 measured = _measured(config);
        uint256 tradable = AgentConfig.tradable(config);
        input.assets = _room(assets.count);
        uint256 count = 0;
        for (uint256 i; i < assets.count; ++i) {
            if ((measured >> i) & 1 == 0) continue;
            uint256 entryAt = _at(assets, i);
            address token = Catalog.tokenAt(assets.table, entryAt);
            input.assets[count++] = Judge.Asset({
                index: i,
                token: token,
                decimals: Catalog.decimalsAt(assets.table, entryAt),
                priced: Catalog.kindAt(assets.table, entryAt) != Catalog.UNPRICED,
                tradable: (tradable >> i) & 1 == 1,
                before: _word(balancesBefore, i + 1),
                afterward: TokenReads.balanceOf(token, account),
                price: 0,
                updatedAt: 0,
                open: false
            });
        }
        Judge.Asset[] memory measuredAssets = input.assets;
        assembly ("memory-safe") {
            mstore(measuredAssets, count)
        }
    }

    /// @dev Room for `length` pointers, without the zeroed struct `new` builds for each: `_measure` sets every slot it
    /// keeps and cuts the length to those.
    function _room(uint256 length) private pure returns (Judge.Asset[] memory list) {
        assembly ("memory-safe") {
            list := mload(0x40)
            mstore(list, length)
            mstore(0x40, add(list, shl(5, add(length, 1))))
        }
    }

    /// @dev Charges `cost`, the cash the operation spent (its fee included), to the agent's day, reverting past its most
    /// per operation or its daily budget: measured, whatever the routes bought.
    function _chargeDailyCash(bytes memory config, bytes32 key, address account, uint256 cost, uint256 time) private {
        if (cost > AgentConfig.maxCashIn(config)) revert OverMaxCash();
        uint256 day = time / DAY;
        uint256 word = $spent[key][account];
        // The low half of a ledger word is the amount.
        // forge-lint: disable-next-line(unsafe-typecast)
        uint256 used = (word >> 128 == day ? uint128(word) : 0) + cost;
        if (used > AgentConfig.dailyCash(config)) revert OverDailyCash();
        // At most the daily budget, a `uint128` (checked above).
        $spent[key][account] = day << 128 | used;
    }

    /// @dev The prices a priced operation is valued at: cash's, and each measured asset's that `Judge` needs, after
    /// checking the chain's sequencer.
    function _price(Catalog.Header memory header, Assets memory assets, Judge.Input memory input) private view {
        Prices.checkSequencer(header.sequencerFeed, header.sequencerGrace, input.time);

        uint256 cashUpdatedAt;
        (input.cashPrice, cashUpdatedAt,) = Prices.read(header.cash, input.time);
        if (input.time > cashUpdatedAt && input.time - cashUpdatedAt > input.prices.pausedAge) {
            revert Judge.PricesStale(header.cash.token);
        }

        for (uint256 i; i < input.assets.length; ++i) {
            Judge.Asset memory asset = input.assets[i];
            if (!Judge.needsPrice(input, asset)) continue;
            Catalog.Entry memory entry = Catalog.entryAt(assets.table, _at(assets, asset.index));
            (asset.price, asset.updatedAt, asset.open) = Prices.read(entry, input.time);
        }
    }

    /// @dev The fee is within `MAX_FEE_BPS` of what the operation traded and within what the catalog's schedule allows.
    function _checkFee(address catalog, Catalog.Header memory header, Outcome memory outcome, uint256 fee)
        private
        view
    {
        if (!TradeMath.isAtMostBps(fee, Fees.tradedCash(outcome), MAX_FEE_BPS)) revert OverFee();
        bytes memory settings = Catalog.read(catalog, header.feeSettingsAt, header.feeSettingsLength);
        if (fee > IFeeSchedule(header.feeSchedule).maxFee(outcome, settings)) revert OverFee();
    }

    function _runRuleSets(bytes memory config, bytes32 key, address account, Outcome memory outcome) private {
        uint256 offset = AgentConfig.firstRuleSet(config);
        uint256 count = AgentConfig.ruleSetCount(config);
        for (uint256 i; i < count; ++i) {
            (address ruleSet, uint256 rulesAt, uint256 length, uint256 next) = AgentConfig.ruleSetAt(config, offset);
            IRuleSet(ruleSet).check(key, account, _slice(config, rulesAt, length), outcome);
            offset = next;
        }
    }

    /// @dev Every allowance the context lists is used up.
    function _checkAllowances(bytes calldata allowances) private view {
        uint256 offset = 0;
        while (offset < allowances.length) {
            address target = address(bytes20(allowances[offset:offset + 20]));
            uint256 length = uint16(bytes2(allowances[offset + 20:offset + 22]));
            bytes memory query = allowances[offset + 22:offset + 22 + length];
            if (TokenReads.firstWord(target, query) != 0) revert AllowanceLeft(target, query);
            offset += 22 + length;
        }
    }

    /// @dev The allowances the operation gives, packed for the context: every ERC-20 `approve` it makes, wherever it
    /// is, and those its legs' adapters list. Only a leg whose setup does more than approve can list any, so only such
    /// a leg's adapter is asked. A stock's allowances change only by the account's own `approve` (a smart account
    /// can't give `permit`'s ECDSA signatures). USDC's `permit` also takes ERC-1271 signatures: the agent's session
    /// may sign one only for Circle's paymaster, capped at a dollar (`packages/chain`'s sessions), so those allowances
    /// stay outside this check by design; widening what a session may sign widens this guard's trust boundary.
    function _allowances(
        bytes memory config,
        address catalog,
        Catalog.Header memory header,
        Assets memory assets,
        UserOpCalls.Call[] memory calls,
        address account
    ) private view returns (bytes memory packed) {
        uint256 start = 0;
        while (start < calls.length && _isUpdate(calls[start], assets, _cashSource(header))) ++start;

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

        Venues memory venues = _venues(config, catalog, header.assets);
        bool needsAdapter = false;
        for (uint256 i = start; i < calls.length; ++i) {
            if (ApproveCalls.isApprove(calls[i].data)) continue;
            (bool isVenueCall, uint256 first) = _venueOf(venues, calls[i].target);
            if (!isVenueCall) {
                needsAdapter = true;
                continue;
            }
            if (needsAdapter) packed = _packLegAllowances(packed, venues, first, catalog, calls, start, i, account);
            needsAdapter = false;
            start = i + 1;
        }
    }

    /// @dev `packed` with the allowances the leg `calls[start:end]` set up and `calls[end]` makes gives beyond
    /// approvals, as the adapter that reads it lists them.
    function _packLegAllowances(
        bytes memory packed,
        Venues memory venues,
        uint256 first,
        address catalog,
        UserOpCalls.Call[] memory calls,
        uint256 start,
        uint256 end,
        address account
    ) private view returns (bytes memory) {
        (bool found, uint256 venue, IVenue.Call[] memory setup,) =
            _read(venues, first, catalog, calls, start, end, account);
        if (!found) revert UnreadableLeg(end);
        (address adapter, address target,, uint256 settingsAt, uint256 settingsLength) =
            Catalog.venueAt(venues.table, _venueAt(venues, venue));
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

    // ---------------------------------------------------------------------------------------------
    // Internal: bytes
    // ---------------------------------------------------------------------------------------------

    /// @dev Whether `token` is one of the agent's tradable assets, and whether it's priced.
    function _tradableAsset(Assets memory assets, address token, uint256 tradable) private pure returns (bool, bool) {
        for (uint256 i; i < assets.count; ++i) {
            uint256 entryAt = _at(assets, i);
            if (Catalog.tokenAt(assets.table, entryAt) != token) continue;
            return ((tradable >> i) & 1 == 1, Catalog.kindAt(assets.table, entryAt) != Catalog.UNPRICED);
        }
        return (false, false);
    }

    /// @dev Whether `token` is one of the agent's assets, tradable or not.
    function _isAsset(Assets memory assets, address token) private pure returns (bool) {
        for (uint256 i; i < assets.count; ++i) {
            if (Catalog.tokenAt(assets.table, _at(assets, i)) == token) return true;
        }
        return false;
    }

    function _selector(bytes memory data) private pure returns (bytes4 value) {
        assembly ("memory-safe") {
            value := mload(add(data, 0x20))
        }
    }

    function _slice(bytes memory data, uint256 start, uint256 length) private pure returns (bytes memory part) {
        part = new bytes(length);
        assembly ("memory-safe") {
            mcopy(add(part, 0x20), add(add(data, 0x20), start), length)
        }
    }

    function _word(bytes calldata data, uint256 index) private pure returns (uint256) {
        return uint256(bytes32(data[32 * index:32 * index + 32]));
    }
}
