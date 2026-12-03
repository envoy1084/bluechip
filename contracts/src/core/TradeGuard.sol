// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {ERC4337} from "solady/accounts/ERC4337.sol";

import {IExecutionPolicy} from "namera/hooks/interfaces/IExecutionPolicy.sol";
import {IPolicy, IUserOpPolicy} from "namera/policies/interfaces/IPolicy.sol";
import {VALIDATION_FAILED, VALIDATION_SUCCESS} from "namera/policies/lib/PolicyBase.sol";
import {PolicyStorage} from "namera/policies/lib/PolicyStorage.sol";
import {UserOpCalls} from "namera/policies/lib/UserOpCalls.sol";

import {IAgentConfigs} from "../interfaces/IAgentConfigs.sol";
import {IFeeSchedule} from "../interfaces/IFeeSchedule.sol";
import {IGuardLedger} from "../interfaces/IGuardLedger.sol";
import {IPricing} from "../interfaces/IPricing.sol";
import {IRuleSet} from "../interfaces/IRuleSet.sol";
import {Outcome} from "../interfaces/types/Outcome.sol";
import {AgentAssets} from "./libraries/AgentAssets.sol";
import {AgentConfig} from "./libraries/AgentConfig.sol";
import {Allowances} from "./libraries/Allowances.sol";
import {Calls} from "./libraries/Calls.sol";
import {CashLedger} from "./libraries/CashLedger.sol";
import {Catalog} from "./libraries/Catalog.sol";
import {ConfigStore} from "./libraries/ConfigStore.sol";
import {Fees} from "./libraries/Fees.sol";
import {Legs} from "./libraries/Legs.sol";
import {Moves} from "./libraries/Moves.sol";
import {TradeMath} from "./libraries/TradeMath.sol";
import {Value} from "./libraries/Value.sol";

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
/// what Chainlink doesn't; rule sets judge outcomes. An agent's configuration (`AgentConfig`, signed by the account's
/// owner when the agent is locked: no admin key) pins all of them by address. Two modules, fixed at deployment, do the
/// work that isn't the guard's own checks: `AgentConfigs` checks and stores configurations (content-addressed, as
/// catalogs are by `Catalogs`; storing one is execution-only, so sessions are configured by owner operations, never in
/// enable mode, and validation only reads them), and `Pricing` reads the prices an operation's moves are valued at.
///
/// Both slots read the same stored configuration, so what validation allows and what the guard measures can't
/// disagree. The execution checks run only through `SessionHook`: a session that lists this guard must list
/// `SessionHook` with it, running the guard (`packages/chain` compiles every agent's session so). State is mappings whose innermost key is the account (associated with it under ERC-7562): the
/// configuration pointers, and each agent's daily cash ledger, keyed by the agent under the hook that writes it, so no
/// other caller of `postCheck` can charge it.
contract TradeGuard is IUserOpPolicy, IExecutionPolicy, IGuardLedger {
    /// @notice One UTC day: the daily cash budget's period.
    uint256 public constant DAY = CashLedger.DAY;

    /// @notice The most calls that set up one leg before its call to the venue (approvals, Permit2's, ...).
    uint256 public constant MAX_SETUP = Legs.MAX_SETUP;

    /// @notice The most any fee may be, in basis points of what the operation traded, whatever its schedule allows.
    uint256 public constant MAX_FEE_BPS = Fees.MAX_BPS;

    /// @notice The most execution policies `SessionHook` runs for one session: where to look for this guard's slot.
    uint256 public constant MAX_EXECUTION_POLICIES = 8;

    /// @dev Each session's configuration, per account.
    mapping(bytes32 key => mapping(address account => address pointer)) internal $configs;
    /// @dev Each agent's cash ledger word (`CashLedger`), per account.
    mapping(bytes32 key => mapping(address account => uint256 word)) internal $spent;

    /// @notice Where configurations are checked and stored: the guard keeps only pointers it returns.
    IAgentConfigs public immutable CONFIGS;
    /// @notice What reads the prices an operation's moves are valued at.
    IPricing public immutable PRICING;
    /// @notice Namera's `SessionHook`, the only hook a configuration may name: the execution slot a session's
    /// validation looks for is the one it configured, so another address can't configure it and lend the checks.
    address public immutable SESSION_HOOK;

    /// @notice Cash left the account and no asset moved: a route paid someone else.
    error CashWithoutAsset();
    /// @notice The agent spent more cash today than its daily budget.
    error OverDailyCash();
    /// @notice One operation spent more cash than the agent's most per operation.
    error OverMaxCash();
    /// @notice The operation paid a fee over what its catalog's fee schedule allows, or over `MAX_FEE_BPS` of what it
    /// traded.
    error OverFee();
    /// @notice A move names a rule set to fill that the agent's configuration doesn't list.
    error NotTheAgentsRuleSet(address ruleSet);
    /// @notice A configuration names a hook other than `SESSION_HOOK`.
    error UnknownHook(address hook);

    // Deployed only by `contracts deploy`, with its modules' addresses, the same on every network.
    // forge-lint: disable-next-line(missing-zero-check)
    constructor(IAgentConfigs configs, IPricing pricing, address sessionHook) {
        CONFIGS = configs;
        PRICING = pricing;
        SESSION_HOOK = sessionHook;
    }

    /// @inheritdoc IPolicy
    function supportsInterface(bytes4 interfaceId) external pure returns (bool) {
        return interfaceId == type(IUserOpPolicy).interfaceId || interfaceId == type(IExecutionPolicy).interfaceId
            || interfaceId == type(IPolicy).interfaceId || interfaceId == 0x01ffc9a7;
    }

    // ---------------------------------------------------------------------------------------------
    // Configurations
    // ---------------------------------------------------------------------------------------------

    /// @inheritdoc IPolicy
    /// @dev `initData` is `abi.encode(AgentConfig.Init)`, published through `CONFIGS` (checked against its catalog and
    /// its rule sets the first time). Both slots are initialized with the same configuration, stored once. The
    /// execution slot arms the agent and, for an agent moving from an earlier release (`Init.carry`), carries its
    /// ledgers over.
    function initializeWithMultiplexer(address account, bytes32 configId, bytes calldata initData) external {
        address pointer = CONFIGS.publish(initData);
        $configs[PolicyStorage.configKey(configId, msg.sender)][account] = pointer;

        // The execution slot carries an agent moving from an earlier release.
        bytes memory config = ConfigStore.load(pointer);
        if (AgentConfig.hook(config) != SESSION_HOOK) revert UnknownHook(AgentConfig.hook(config));
        if (msg.sender == SESSION_HOOK) {
            AgentConfig.Carry memory carry = CONFIGS.carryOf(initData);
            bytes32 key = PolicyStorage.configKey(AgentConfig.agent(config), msg.sender);
            if (carry.fromGuard != address(0)) _carry(config, key, account, carry);
        }
        // `publish` runs views (the catalog, its adapters, the rule sets' `validate`) and a data contract's deployment,
        // which runs no code: nothing can re-enter.
        // forge-lint: disable-next-line(reentrancy-events)
        emit PolicySet(configId, msg.sender, account);
    }

    /// @notice The data contract holding the configuration `id` that `multiplexer` set for `account`, or 0.
    function configOf(bytes32 id, address multiplexer, address account) external view returns (address) {
        return $configs[PolicyStorage.configKey(id, multiplexer)][account];
    }

    /// @inheritdoc IGuardLedger
    function spent(bytes32 agent, address hook, address account, uint256 time) external view returns (uint256) {
        return CashLedger.spentOn($spent[PolicyStorage.configKey(agent, hook)][account], time);
    }

    // ---------------------------------------------------------------------------------------------
    // Validation
    // ---------------------------------------------------------------------------------------------

    /// @inheritdoc IUserOpPolicy
    /// @dev This session runs the guard after the calls too (`_runsAfterCalls`), and the operation's nonce key ends with
    /// the agent's lane. The calls, in a batch that reverts as a whole when one fails: price updates for the agent's sourced assets first (no
    /// value, `IPriceSource.update`), then legs (`Legs.check`), then at most one fee call (`Calls.takeFee`). Anything
    /// else fails. Fails rather than reverts, so the bundler drops it at no cost.
    function checkUserOpPolicy(bytes32 id, ERC4337.PackedUserOperation calldata userOp)
        external
        view
        returns (uint256)
    {
        address account = userOp.sender;
        address pointer = _pointer(id, msg.sender, account);
        bytes memory config = ConfigStore.load(pointer);
        if (!_runsAfterCalls(id, config, account, pointer)) return VALIDATION_FAILED;
        // The EntryPoint's nonce is `key << 64 | sequence`, and Kernel's key ends with the two bytes of the lane: the
        // signed nonce says which agent's sequence the operation takes, so one agent can't spend another's.
        // forge-lint: disable-next-line(unsafe-typecast)
        if (uint16(userOp.nonce >> 64) != AgentConfig.lane(config)) return VALIDATION_FAILED;
        // A `try` batch skips a failing call and goes on: the guard would judge calls that didn't all happen.
        if (!Calls.revertsOnFailure(userOp.callData)) return VALIDATION_FAILED;
        address catalog = AgentConfig.catalog(config);
        Catalog.Header memory header = Catalog.header(catalog);
        AgentAssets.Assets memory assets = AgentAssets.load(config, catalog);

        UserOpCalls.Call[] memory calls = UserOpCalls.decode(userOp.callData, account);
        // The fee is cash out like a buy's: it counts toward the most per operation and the day.
        uint256 total = Calls.takeFee(calls, header, userOp.callData, account);
        if (total > AgentConfig.maxCashIn(config)) return VALIDATION_FAILED;
        uint256 start = Calls.updates(calls, assets, header);
        if (start > Calls.updatable(assets, header) || start == calls.length) return VALIDATION_FAILED;

        (bool ok, uint256 cashIn) = Legs.check(calls, start, config, catalog, header, assets, account);
        // The legs' buys, as their adapters read them: what the operation means to spend. An opaque route may buy other
        // assets than it names, so execution checks the cash that actually left against the same limits.
        if (!ok || cashIn > AgentConfig.maxCashIn(config) - total) return VALIDATION_FAILED;
        total += cashIn;
        return _withinDailyCash(config, userOp, total) ? VALIDATION_SUCCESS : VALIDATION_FAILED;
    }

    // ---------------------------------------------------------------------------------------------
    // Execution
    // ---------------------------------------------------------------------------------------------

    /// @inheritdoc IExecutionPolicy
    /// @dev The context: the configuration's pointer (20 bytes), the fee the operation pays (a word), a word per balance
    /// before the calls (`Moves.balances`), then the allowances to check after them (`Allowances.given`).
    function preCheck(bytes32 id, address account, bytes calldata execData)
        external
        view
        returns (bytes memory context)
    {
        address pointer = _pointer(id, msg.sender, account);
        bytes memory config = ConfigStore.load(pointer);
        address catalog = AgentConfig.catalog(config);
        Catalog.Header memory header = Catalog.header(catalog);
        AgentAssets.Assets memory assets = AgentAssets.load(config, catalog);

        uint256[] memory balances = Moves.balances(config, header, assets, account);
        UserOpCalls.Call[] memory calls = UserOpCalls.decode(execData, account);
        uint256 fee = Calls.takeFee(calls, header, execData, account);
        uint256 start = Calls.updates(calls, assets, header);
        bytes memory allowances = Allowances.given(calls, start, config, catalog, header, account);
        // A layout only `postCheck` reads back, never hashed for its parts.
        // forge-lint: disable-next-line(encode-packed-collision)
        return abi.encodePacked(pointer, fee, balances, allowances);
    }

    /// @inheritdoc IExecutionPolicy
    function postCheck(bytes32, address account, bytes calldata context) external {
        bytes memory config = ConfigStore.load(address(bytes20(context[:20])));
        address catalog = AgentConfig.catalog(config);
        Catalog.Header memory header = Catalog.header(catalog);
        uint256 fee = uint256(bytes32(context[20:52]));
        Moves.Input memory input = _measure(config, catalog, header, account, context);
        uint256 cashAfter = input.cashAfter;
        // The rules judge the trade, never the fee: cash as it would be without it. The fee call is exactly a cash
        // transfer that reverts the operation if it fails (`Calls.takeFee`), so it moved exactly this much.
        input.cashAfter = cashAfter + fee;
        (uint256 moved, bool priced) = Moves.check(input);
        // An operation that moved no asset has nothing for the rules to judge, unless cash left: no agent operation
        // pays out cash for nothing (gas paid in cash is the paymaster's, after the operation; a fee only with a
        // trade), so a route that did, through a venue validation can't read inside, is refused here.
        if (moved == 0) {
            if (cashAfter < input.cashBefore || fee != 0) revert CashWithoutAsset();
            return;
        }

        // What the trade spent, and the fee whichever way the trade went: a sale's proceeds don't hide its fee.
        bytes32 key = PolicyStorage.configKey(AgentConfig.agent(config), msg.sender);
        uint256 cost = (input.cashAfter < input.cashBefore ? input.cashBefore - input.cashAfter : 0) + fee;
        if (cost != 0) _chargeDailyCash(config, key, account, cost, input.time);
        if (priced) _price(config, catalog, input);
        Outcome memory outcome = Value.outcomeOf(input, priced);
        if (fee != 0) _checkFee(catalog, header, outcome, fee);
        _runRuleSets(config, key, account, outcome);
    }

    // ---------------------------------------------------------------------------------------------
    // Internal
    // ---------------------------------------------------------------------------------------------

    /// @dev Fills the agent's ledgers from the release it moves from: today's cash from that release's guard, and each
    /// named rule set's ledgers from its predecessor's. Every ledger keeps the larger of the two, so a wrong or hostile
    /// source can only make this agent stricter, until its day or window passes. Runs in the owner's operation that
    /// enables the session, never in validation.
    function _carry(bytes memory config, bytes32 key, address account, AgentConfig.Carry memory carry) private {
        bytes32 agent = AgentConfig.agent(config);
        uint256 theirs = IGuardLedger(carry.fromGuard).spent(agent, carry.fromHook, account, block.timestamp);
        $spent[key][account] = CashLedger.carry($spent[key][account], block.timestamp, theirs);
        if (carry.ruleSets.length == 0) return;

        address catalog = AgentConfig.catalog(config);
        AgentAssets.Assets memory assets = AgentAssets.load(config, catalog);
        address[] memory tokens = new address[](assets.count);
        for (uint256 i; i < assets.count; ++i) {
            tokens[i] = Catalog.tokenAt(assets.table, AgentAssets.entryOf(assets, i));
        }
        bytes32 fromKey = PolicyStorage.configKey(agent, carry.fromHook);
        for (uint256 i; i < carry.ruleSets.length; ++i) {
            AgentConfig.RuleSetCarry memory pair = carry.ruleSets[i];
            IRuleSet(pair.to)
                .carry(key, account, _rulesOf(config, pair.to), pair.from, carry.fromGuard, fromKey, tokens);
        }
    }

    /// @dev The agent's rules in `ruleSet`, which its configuration must list.
    function _rulesOf(bytes memory config, address ruleSet) private pure returns (bytes memory) {
        uint256 offset = AgentConfig.firstRuleSet(config);
        for (uint256 i; i < AgentConfig.ruleSetCount(config); ++i) {
            (address listed, uint256 rulesAt, uint256 length, uint256 next) = AgentConfig.ruleSetAt(config, offset);
            if (listed == ruleSet) return _slice(config, rulesAt, length);
            offset = next;
        }
        revert NotTheAgentsRuleSet(ruleSet);
    }

    /// @dev The operation's moves, from the balances `preCheck` kept against those now, once every allowance it gave
    /// is used up.
    function _measure(
        bytes memory config,
        address catalog,
        Catalog.Header memory header,
        address account,
        bytes calldata context
    ) private view returns (Moves.Input memory) {
        AgentAssets.Assets memory assets = AgentAssets.load(config, catalog);
        uint256 allowancesAt = 52 + 32 * (assets.count + 1);
        Allowances.requireUsedUp(context[allowancesAt:]);
        return Moves.measure(config, header, assets, context[52:allowancesAt], account);
    }

    function _pointer(bytes32 id, address multiplexer, address account) private view returns (address pointer) {
        pointer = $configs[PolicyStorage.configKey(id, multiplexer)][account];
        if (pointer == address(0)) revert PolicyNotInitialized(id, multiplexer, account);
    }

    /// @dev Whether this session runs the guard after its calls: `SessionHook` configured it, with the same
    /// configuration, as one of the session's execution policies. The hook keys a session's `index`th execution policy
    /// `keccak256(abi.encode(id, index))`, where `id` is the session's user operation policies' (this slot's) id, so
    /// each session proves its own: another session of the same agent can't lend it the checks after the calls.
    function _runsAfterCalls(bytes32 id, bytes memory config, address account, address pointer)
        private
        view
        returns (bool)
    {
        address hook = AgentConfig.hook(config);
        for (uint256 i; i < MAX_EXECUTION_POLICIES; ++i) {
            bytes32 executionId = keccak256(abi.encode(id, i));
            if ($configs[PolicyStorage.configKey(executionId, hook)][account] == pointer) return true;
        }
        return false;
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
        return CashLedger.spentOn($spent[key][userOp.sender], time) + buys <= AgentConfig.dailyCash(config);
    }

    /// @dev Charges `cost`, the cash the operation spent (its fee included), to the agent's day, reverting past its most
    /// per operation or its daily budget: measured, whatever the routes bought.
    function _chargeDailyCash(bytes memory config, bytes32 key, address account, uint256 cost, uint256 time) private {
        if (cost > AgentConfig.maxCashIn(config)) revert OverMaxCash();
        (uint256 word, uint256 used) = CashLedger.charge($spent[key][account], time, cost);
        if (used > AgentConfig.dailyCash(config)) revert OverDailyCash();
        // At most the daily budget, a `uint128` (checked above).
        $spent[key][account] = word;
    }

    /// @dev Fills in the prices a priced operation is valued at: cash's, and each measured asset's that `Value` needs.
    function _price(bytes memory config, address catalog, Moves.Input memory input) private view {
        (IPricing.Quote memory cash, IPricing.Quote[] memory quotes) =
            PRICING.quote(catalog, _needingPrices(config, input), input.time);
        (input.cashPrice, input.cashUpdatedAt, input.cashOpen) = (cash.price, cash.updatedAt, cash.open);
        uint256 next = 0;
        for (uint256 i; i < input.assets.length; ++i) {
            Moves.Asset memory asset = input.assets[i];
            if (!Moves.needsPrice(input, asset)) continue;
            IPricing.Quote memory read = quotes[next++];
            asset.price = read.price;
            asset.updatedAt = read.updatedAt;
            asset.open = read.open;
        }
    }

    /// @dev The catalog indices of the measured assets that need a price, in their order.
    function _needingPrices(bytes memory config, Moves.Input memory input)
        private
        pure
        returns (uint256[] memory entries)
    {
        entries = new uint256[](input.assets.length);
        uint256 count = 0;
        for (uint256 i; i < input.assets.length; ++i) {
            if (!Moves.needsPrice(input, input.assets[i])) continue;
            entries[count++] = AgentConfig.assetAt(config, input.assets[i].index);
        }
        assembly ("memory-safe") {
            mstore(entries, count)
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

    function _slice(bytes memory data, uint256 start, uint256 length) private pure returns (bytes memory part) {
        part = new bytes(length);
        assembly ("memory-safe") {
            mcopy(add(part, 0x20), add(add(data, 0x20), start), length)
        }
    }
}
