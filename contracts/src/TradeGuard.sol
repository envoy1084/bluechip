// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {ERC4337} from "solady/accounts/ERC4337.sol";

import {IExecutionPolicy} from "namera/hooks/interfaces/IExecutionPolicy.sol";
import {IPolicy, IUserOpPolicy} from "namera/policies/interfaces/IPolicy.sol";
import {VALIDATION_FAILED, VALIDATION_SUCCESS} from "namera/policies/lib/PolicyBase.sol";
import {PolicyStorage} from "namera/policies/lib/PolicyStorage.sol";
import {UserOpCalls} from "namera/policies/lib/UserOpCalls.sol";

import {Catalogs} from "./Catalogs.sol";
import {IPriceSource} from "./interfaces/IPriceSource.sol";
import {
    BOUNDS_LOSS,
    IRuleSet,
    NEEDS_ALL_PRICED,
    NEEDS_PORTFOLIO,
    NEEDS_TRADABLE_PRICED
} from "./interfaces/IRuleSet.sol";
import {IVenue} from "./interfaces/IVenue.sol";
import {AgentConfig} from "./lib/AgentConfig.sol";
import {Catalog} from "./lib/Catalog.sol";
import {ConfigStore} from "./lib/ConfigStore.sol";
import {Judge} from "./lib/Judge.sol";
import {Outcome} from "./lib/Outcome.sol";
import {Prices} from "./lib/Prices.sol";
import {TokenReads} from "./lib/TokenReads.sol";

/// @title TradeGuard
/// @notice bluechip's policy for an agent's session, in both of its slots: Smart Sessions' user operation policy
/// (validation) and `SessionHook`'s execution policy (around the calls). An agent may only trade its assets against
/// its catalog's cash or each other, through its venues, with exact approvals, every output paid to the account,
/// within the most cash per asset per operation and per UTC day; after the calls, the guard measures what moved,
/// values it when every asset that moved is priced, and runs the agent's rule sets.
/// @dev Everything that varies is outside this contract: a catalog (published once in `Catalogs`) lists a chain's
/// cash, assets, prices and venues; venue adapters read swap calls; price sources price what Chainlink doesn't; rule
/// sets judge outcomes. An agent's configuration (`AgentConfig`, signed by the account's owner when the agent is
/// locked: no admin key) pins all of them by address. Configurations are content-addressed (`ConfigStore`), as
/// catalogs are by `Catalogs`: deploying one is execution-only, so sessions are configured by owner operations, never in enable
/// mode; validation only reads them.
///
/// Both slots read the same stored configuration, so what validation allows and what the guard measures can't
/// disagree. State is mappings whose innermost key is the account (associated with it under ERC-7562): the
/// configuration pointers, and each agent's daily cash ledger, keyed by the agent under the hook that writes it, so no
/// other caller of `postCheck` can charge it.
contract TradeGuard is IUserOpPolicy, IExecutionPolicy {
    /// @notice One UTC day: the daily cash budget's period.
    uint256 public constant DAY = 1 days;

    bytes4 internal constant APPROVE = 0x095ea7b3;
    /// @dev `approve(address,uint256)`: a selector and two words.
    uint256 internal constant APPROVE_LENGTH = 4 + 2 * 32;

    /// @dev An agent's assets: its configuration, and the catalog's entries for them copied in one read of the range
    /// they span, from the catalog's `first` index; `_at` is where the agent's `i`th asset's entry starts.
    struct Assets {
        bytes config;
        bytes table;
        uint256 first;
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
    /// @notice A venue's routes are opaque, and no rule set bounds what the agent loses.
    error LossUnbounded();
    /// @notice The operation left an allowance of `token` to `spender`: a route took less than it was approved for.
    error AllowanceLeft(address token, address spender);
    /// @notice Cash left the account and no asset moved: a route paid someone else.
    error CashWithoutAsset();
    /// @notice The agent spent more cash today than its daily budget.
    error OverDailyCash();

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
    /// @dev The calls: price updates for the agent's sourced assets first (no value, `IPriceSource.update`), then
    /// approve and swap pairs. Anything else fails. Fails rather than reverts, so the bundler drops it at no cost.
    function checkUserOpPolicy(bytes32 id, ERC4337.PackedUserOperation calldata userOp)
        external
        view
        returns (uint256)
    {
        address account = userOp.sender;
        bytes memory config = _config(id, msg.sender, account);
        address catalog = AgentConfig.catalog(config);
        Catalog.Header memory header = Catalog.header(catalog);
        Assets memory assets = _assets(config, catalog);

        UserOpCalls.Call[] memory calls = UserOpCalls.decode(userOp.callData, account);
        uint256 first = 0;
        while (first < calls.length && _isUpdate(calls[first], assets)) ++first;
        uint256 rest = calls.length - first;
        if (first > assets.count || rest == 0 || rest % 2 != 0 || rest / 2 > AgentConfig.maxPairs(config)) {
            return VALIDATION_FAILED;
        }

        uint256[] memory bought = new uint256[](assets.count);
        uint256 total = 0;
        for (uint256 i = first; i < calls.length; i += 2) {
            (bool ok, uint256 index, uint256 cashIn) =
                _checkPair(config, header, catalog, assets, calls[i], calls[i + 1], account);
            if (!ok) return VALIDATION_FAILED;
            if (cashIn == 0) continue;
            bought[index] += cashIn;
            total += cashIn;
        }

        uint256 maxCashIn = AgentConfig.maxCashIn(config);
        for (uint256 i; i < bought.length; ++i) {
            if (bought[i] > maxCashIn) return VALIDATION_FAILED;
        }
        return _withinDailyCash(config, userOp, total) ? VALIDATION_SUCCESS : VALIDATION_FAILED;
    }

    // ---------------------------------------------------------------------------------------------
    // Execution
    // ---------------------------------------------------------------------------------------------

    /// @inheritdoc IExecutionPolicy
    /// @dev The context: the configuration's pointer (20 bytes), a word per balance before the calls (cash, then each
    /// of the agent's assets; 0 for one the scope doesn't measure), then a word per approved token and per spender.
    function preCheck(bytes32 id, address account, bytes calldata execData)
        external
        view
        returns (bytes memory context)
    {
        address pointer = _pointer(id, msg.sender, account);
        bytes memory config = ConfigStore.load(pointer);
        address catalog = AgentConfig.catalog(config);
        Assets memory assets = _assets(config, catalog);

        uint256 measured = _measured(config);
        uint256[] memory balances = new uint256[](assets.count + 1);
        balances[0] = TokenReads.balanceOf(Catalog.cash(catalog), account);
        for (uint256 i; i < assets.count; ++i) {
            if ((measured >> i) & 1 == 0) continue;
            balances[i + 1] = TokenReads.balanceOf(Catalog.tokenAt(assets.table, _at(assets, i)), account);
        }

        (address[] memory tokens, address[] memory spenders) = _approvals(execData, account);
        // A layout only `postCheck` reads back, never hashed for its parts.
        // forge-lint: disable-next-line(encode-packed-collision)
        return abi.encodePacked(pointer, balances, tokens, spenders);
    }

    /// @inheritdoc IExecutionPolicy
    function postCheck(bytes32, address account, bytes calldata context) external {
        bytes memory config = ConfigStore.load(address(bytes20(context[:20])));
        address catalog = AgentConfig.catalog(config);
        Catalog.Header memory header = Catalog.header(catalog);
        Assets memory assets = _assets(config, catalog);
        uint256 approvalsAt = 20 + 32 * (assets.count + 1);

        _checkAllowances(context[approvalsAt:], account);

        Judge.Input memory input = _measure(config, header, assets, context[20:approvalsAt], account);
        (uint256 moved, bool priced) = Judge.checkMoves(input);
        // An operation that moved no asset has nothing for the rules to judge, unless cash left: no agent operation
        // pays out cash for nothing (gas paid in cash is the paymaster's, after the operation), so a route that did,
        // through a venue validation can't read inside, is refused here.
        if (moved == 0) {
            if (input.cashAfter < input.cashBefore) revert CashWithoutAsset();
            return;
        }

        bytes32 key = PolicyStorage.configKey(AgentConfig.agent(config), msg.sender);
        _chargeDailyCash(config, key, account, input);
        if (priced) _price(header, assets, input);
        Outcome memory outcome = Judge.value(input, priced);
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

    /// @dev A price update: no value, `IPriceSource.update`, to the source of one of the agent's sourced assets.
    function _isUpdate(UserOpCalls.Call memory call, Assets memory assets) private pure returns (bool) {
        if (call.value != 0 || call.data.length < 4 || _selector(call.data) != IPriceSource.update.selector) {
            return false;
        }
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

    /// @dev An exact approve and the swap it pays for. Returns the agent's asset a buy buys and the cash it spends
    /// (0 for a sell or a switch).
    function _checkPair(
        bytes memory config,
        Catalog.Header memory header,
        address catalog,
        Assets memory assets,
        UserOpCalls.Call memory approval,
        UserOpCalls.Call memory swapCall,
        address account
    ) private view returns (bool ok, uint256 index, uint256 cashIn) {
        if (approval.value != 0 || swapCall.value != 0) return (false, 0, 0);
        if (approval.data.length != APPROVE_LENGTH || _selector(approval.data) != APPROVE) return (false, 0, 0);

        (bool found, bool opaque, IVenue.Swap memory swap) = _decode(config, header, catalog, swapCall, account);
        if (!found) return (false, 0, 0);
        (address spender, uint256 approved) = abi.decode(_args(approval.data), (address, uint256));
        if (approval.target != swap.tokenIn || spender != swap.spender || approved != swap.amountIn) {
            return (false, 0, 0);
        }
        return _checkKind(config, header.cash.token, assets, swap, opaque);
    }

    /// @dev The swap one of the agent's venues reads `swapCall` as: the first venue whose target it calls and whose
    /// adapter accepts it.
    function _decode(
        bytes memory config,
        Catalog.Header memory header,
        address catalog,
        UserOpCalls.Call memory swapCall,
        address account
    ) private view returns (bool found, bool opaque, IVenue.Swap memory swap) {
        uint256 venues = AgentConfig.venueCount(config);
        for (uint256 i; i < venues; ++i) {
            (address adapter, address target, bool venueOpaque, uint256 settingsAt, uint256 length) =
                Catalog.venue(catalog, header.assets, AgentConfig.venueAt(config, i));
            if (target != swapCall.target) continue;
            // An adapter that fails to read the call refuses it, as any other venue's would.
            try IVenue(adapter)
                .decode(target, swapCall.data, account, Catalog.read(catalog, settingsAt, length)) returns (
                bool ok, IVenue.Swap memory decoded
            ) {
                if (ok) return (true, venueOpaque, decoded);
            } catch {}
        }
    }

    /// @dev A buy (cash to an asset), a sell (an asset to cash) or a switch (an asset to another, both priced), of
    /// tradable assets, allowed by the mode; an opaque venue only for priced assets, whose loss the rules can bound.
    function _checkKind(bytes memory config, address cash, Assets memory assets, IVenue.Swap memory swap, bool opaque)
        private
        pure
        returns (bool ok, uint256 index, uint256 cashIn)
    {
        uint256 tradable = AgentConfig.tradable(config);
        uint8 mode = AgentConfig.mode(config);
        (bool inIsAsset,, bool inPriced) = _indexOf(assets, swap.tokenIn, tradable);
        (bool outIsAsset, uint256 outIndex, bool outPriced) = _indexOf(assets, swap.tokenOut, tradable);

        if (swap.tokenIn == cash && outIsAsset) {
            if (mode == AgentConfig.SELL || (opaque && !outPriced)) return (false, 0, 0);
            return (true, outIndex, swap.amountIn);
        }
        if (inIsAsset && swap.tokenOut == cash) return (mode != AgentConfig.BUY && !(opaque && !inPriced), 0, 0);
        if (inIsAsset && outIsAsset) return (mode == AgentConfig.BOTH && inPriced && outPriced, 0, 0);
        return (false, 0, 0);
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

    /// @dev Charges the cash the operation spent to the agent's day, reverting past its daily budget.
    function _chargeDailyCash(bytes memory config, bytes32 key, address account, Judge.Input memory input) private {
        if (input.cashAfter >= input.cashBefore) return;
        uint256 cost = input.cashBefore - input.cashAfter;
        uint256 day = input.time / DAY;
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

    function _runRuleSets(bytes memory config, bytes32 key, address account, Outcome memory outcome) private {
        uint256 offset = AgentConfig.firstRuleSet(config);
        uint256 count = AgentConfig.ruleSetCount(config);
        for (uint256 i; i < count; ++i) {
            (address ruleSet, uint256 rulesAt, uint256 length, uint256 next) = AgentConfig.ruleSetAt(config, offset);
            IRuleSet(ruleSet).check(key, account, _slice(config, rulesAt, length), outcome);
            offset = next;
        }
    }

    function _checkAllowances(bytes calldata approvals, address account) private view {
        uint256 count = approvals.length / 64;
        for (uint256 i = 0; i < count; ++i) {
            address token = address(bytes20(approvals[32 * i + 12:32 * i + 32]));
            address spender = address(bytes20(approvals[32 * (count + i) + 12:32 * (count + i) + 32]));
            if (TokenReads.allowance(token, account, spender) != 0) revert AllowanceLeft(token, spender);
        }
    }

    /// @dev The tokens and spenders of every `approve` the operation makes. A stock's allowances change only by the
    /// account's own `approve` (a smart account can't give `permit`'s ECDSA signatures). USDC's `permit` also takes
    /// ERC-1271 signatures: the agent's session may sign one only for Circle's paymaster, capped at a dollar
    /// (`packages/chain`'s sessions), so those allowances stay outside this check by design; widening what a session
    /// may sign widens this guard's trust boundary.
    function _approvals(bytes calldata execData, address account)
        private
        pure
        returns (address[] memory tokens, address[] memory spenders)
    {
        UserOpCalls.Call[] memory calls = UserOpCalls.decode(execData, account);
        tokens = new address[](calls.length);
        spenders = new address[](calls.length);
        uint256 count = 0;
        for (uint256 i = 0; i < calls.length; ++i) {
            bytes memory data = calls[i].data;
            if (data.length != APPROVE_LENGTH || _selector(data) != APPROVE) continue;
            address spender;
            assembly ("memory-safe") {
                // The word after the selector, cut to an address as the token's ABI decoder reads it.
                spender := and(mload(add(data, 0x24)), 0xffffffffffffffffffffffffffffffffffffffff)
            }
            tokens[count] = calls[i].target;
            spenders[count++] = spender;
        }
        assembly ("memory-safe") {
            mstore(tokens, count)
            mstore(spenders, count)
        }
    }

    // ---------------------------------------------------------------------------------------------
    // Internal: bytes
    // ---------------------------------------------------------------------------------------------

    /// @dev Whether `token` is one of the agent's tradable assets, its position, and whether it's priced.
    function _indexOf(Assets memory assets, address token, uint256 tradable)
        private
        pure
        returns (bool, uint256, bool)
    {
        for (uint256 i; i < assets.count; ++i) {
            uint256 entryAt = _at(assets, i);
            if (Catalog.tokenAt(assets.table, entryAt) != token) continue;
            return ((tradable >> i) & 1 == 1, i, Catalog.kindAt(assets.table, entryAt) != Catalog.UNPRICED);
        }
        return (false, 0, false);
    }

    function _selector(bytes memory data) private pure returns (bytes4 value) {
        assembly ("memory-safe") {
            value := mload(add(data, 0x20))
        }
    }

    /// @dev A call's arguments: its data after the selector.
    function _args(bytes memory data) private pure returns (bytes memory args) {
        return _slice(data, 4, data.length - 4);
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
