// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {ERC4337} from "solady/accounts/ERC4337.sol";

import {IPolicy, IUserOpPolicy} from "namera/policies/interfaces/IPolicy.sol";
import {Period} from "namera/policies/lib/Period.sol";
import {VALIDATION_FAILED, VALIDATION_SUCCESS} from "namera/policies/lib/PolicyBase.sol";
import {PolicyStorage} from "namera/policies/lib/PolicyStorage.sol";
import {UserOpCalls} from "namera/policies/lib/UserOpCalls.sol";

import {ConfigStore} from "./lib/ConfigStore.sol";
import {TradeConfig} from "./lib/TradeConfig.sol";
import {CallArgs, Leg} from "./lib/calls/CallArgs.sol";
import {KyberCalls} from "./lib/calls/KyberCalls.sol";
import {SlipstreamCalls} from "./lib/calls/SlipstreamCalls.sol";
import {ZeroExCalls} from "./lib/calls/ZeroExCalls.sol";

/// @title TradePolicy
/// @notice bluechip's validation policy for an agent's session: the agent may only trade USDC and its stocks (buys,
/// sells, and switches from one stock to another) through the venues its owner listed (Aerodrome Slipstream pools,
/// KyberSwap, 0x), in its direction, with exact approvals and every output paid to the account, within the most USDC
/// per stock per operation and per UTC day. A failing operation is dropped by the bundler and costs nothing.
/// @dev The session's user operation policy, run by Smart Sessions (the multiplexer) during ERC-4337 validation: it
/// checks every call of every operation, so the session lets calls through Namera's `AllowPolicy` as its fallback
/// action. Not built on Namera's `PolicyBase`, whose configuration lives in storage words: here each configuration is
/// content-addressed (`ConfigStore`), so renewing an agent with the same configuration writes one pointer. Its state
/// (the pointers, the day's counters) is mappings whose innermost key is the account, which ERC-7562 associates with
/// the account. The day's counter is keyed by the agent (the same in every session of one agent), so a renewal's new
/// session starts from what the agent already spent today; keyed by the multiplexer too, so no other caller charges it.
contract TradePolicy is IUserOpPolicy {
    /// @notice One UTC day: the daily budget's period.
    uint256 public constant DAY = 1 days;

    bytes4 internal constant APPROVE = 0x095ea7b3;
    /// @dev `approve(address,uint256)`: a selector and two words.
    uint256 internal constant APPROVE_LENGTH = 4 + 2 * 32;
    /// @dev Counters keep a day index above a 208-bit amount.
    uint256 private constant AMOUNT_BITS = 208;
    uint256 private constant AMOUNT_MASK = (1 << AMOUNT_BITS) - 1;
    bytes32 private constant DAILY_BUYS = keccak256("bluechip.daily-buys");

    address public immutable USDC;

    /// @dev The data contract holding each session's packed configuration, per account.
    mapping(bytes32 key => mapping(address account => address pointer)) internal $configs;
    /// @dev Each agent's spending in its latest charged day, per account: `dayIndex << AMOUNT_BITS | usdcSpent`.
    mapping(bytes32 counter => mapping(address account => uint256 word)) internal $counters;

    // Deployed only by `contracts deploy`, with the network's USDC: the CREATE2 address fixes it.
    // forge-lint: disable-next-line(missing-zero-check)
    constructor(address usdc) {
        USDC = usdc;
    }

    /// @inheritdoc IPolicy
    function supportsInterface(bytes4 interfaceId) external pure returns (bool) {
        return interfaceId == type(IUserOpPolicy).interfaceId || interfaceId == type(IPolicy).interfaceId
            || interfaceId == 0x01ffc9a7;
    }

    /// @inheritdoc IPolicy
    /// @dev `initData` is `abi.encode(TradeConfig.Init)`, validated and packed by `TradeConfig.pack`.
    function initializeWithMultiplexer(address account, bytes32 configId, bytes calldata initData) external {
        address pointer = ConfigStore.store(TradeConfig.pack(initData, USDC));
        $configs[PolicyStorage.configKey(configId, msg.sender)][account] = pointer;
        // The only external call before it deploys a data contract, which runs no code: nothing can re-enter.
        // forge-lint: disable-next-line(reentrancy-events)
        emit PolicySet(configId, msg.sender, account);
    }

    /// @inheritdoc IUserOpPolicy
    function checkUserOpPolicy(bytes32 id, ERC4337.PackedUserOperation calldata userOp) external returns (uint256) {
        bytes memory config = _config(id, msg.sender, userOp.sender);
        if (TradeConfig.version(config) != TradeConfig.VERSION) return VALIDATION_FAILED;

        UserOpCalls.Call[] memory calls = UserOpCalls.decode(userOp.callData, userOp.sender);
        uint256 pairs = calls.length / 2;
        if (calls.length == 0 || calls.length % 2 != 0 || pairs > TradeConfig.maxPairs(config)) {
            return VALIDATION_FAILED;
        }

        uint256[] memory boughtPerStock = new uint256[](TradeConfig.stockCount(config));
        uint256 bought = 0;
        for (uint256 i = 0; i < calls.length; i += 2) {
            (bool ok, uint256 stockIndex, uint256 usdcIn) = _checkPair(config, calls[i], calls[i + 1], userOp.sender);
            if (!ok) return VALIDATION_FAILED;
            if (usdcIn == 0) continue;
            boughtPerStock[stockIndex] += usdcIn;
            bought += usdcIn;
        }

        uint256 maxUsdcIn = TradeConfig.maxUsdcIn(config);
        for (uint256 i; i < boughtPerStock.length; ++i) {
            if (boughtPerStock[i] > maxUsdcIn) return VALIDATION_FAILED;
        }
        return _chargeDay(TradeConfig.agent(config), userOp, bought, TradeConfig.dailyBudget(config));
    }

    /// @notice What `account`'s agent has spent on buys in the UTC day containing `time`, in any of its sessions,
    /// read through the configuration `id` that `multiplexer` set. Lets bluechip show what's left of an agent's budget.
    function spent(bytes32 id, address multiplexer, address account, uint256 time) external view returns (uint256) {
        address pointer = $configs[PolicyStorage.configKey(id, multiplexer)][account];
        if (pointer == address(0)) return 0;
        bytes32 counter = _dayCounter(TradeConfig.agent(ConfigStore.load(pointer)), multiplexer);
        (uint256 latest, uint256 used) = _unpack($counters[counter][account]);
        return latest == Period.index(DAY, time) ? used : 0;
    }

    /// @notice The data contract holding the configuration `id` that `multiplexer` set for `account`, or 0.
    function configOf(bytes32 id, address multiplexer, address account) external view returns (address) {
        return $configs[PolicyStorage.configKey(id, multiplexer)][account];
    }

    /// @dev Checks an approve and the swap it pays for. Returns the stock a buy buys and the USDC it spends (0 for a
    /// sell or a switch, which spend no USDC).
    function _checkPair(
        bytes memory config,
        UserOpCalls.Call memory approval,
        UserOpCalls.Call memory swapCall,
        address account
    ) private view returns (bool ok, uint256 stockIndex, uint256 usdcIn) {
        if (approval.value != 0 || swapCall.value != 0) return (false, 0, 0);
        if (approval.data.length != APPROVE_LENGTH || CallArgs.selector(approval.data) != APPROVE) {
            return (false, 0, 0);
        }

        Leg memory leg;
        (ok, leg) = _decodeSwap(config, swapCall, account);
        if (!ok) return (false, 0, 0);

        (bool spenderOk, address spender) = CallArgs.addr(approval.data, 4);
        (, uint256 approved) = CallArgs.word(approval.data, 4 + 32);
        if (!spenderOk || spender != swapCall.target || approval.target != leg.tokenIn || approved != leg.amountIn) {
            return (false, 0, 0);
        }

        return _checkKind(config, leg);
    }

    /// @dev The swap's leg, from the decoder its venue and selector call for.
    function _decodeSwap(bytes memory config, UserOpCalls.Call memory swapCall, address account)
        private
        pure
        returns (bool ok, Leg memory leg)
    {
        (bool found, uint8 kind, uint8 shapes, address settler) = TradeConfig.venue(config, swapCall.target);
        if (!found) return (false, leg);

        bytes4 selector = CallArgs.selector(swapCall.data);
        if (kind == TradeConfig.SLIPSTREAM) {
            if (selector == SlipstreamCalls.EXACT_INPUT_SINGLE && shapes & TradeConfig.SINGLE != 0) {
                return SlipstreamCalls.single(swapCall.data, account, config);
            }
            if (selector == SlipstreamCalls.EXACT_INPUT && shapes & TradeConfig.PATH != 0) {
                return SlipstreamCalls.path(swapCall.data, account, config);
            }
            return (false, leg);
        }
        if (kind == TradeConfig.KYBER && selector == KyberCalls.SWAP) return KyberCalls.swap(swapCall.data, account);
        if (kind == TradeConfig.ZEROX && selector == ZeroExCalls.EXEC) {
            return ZeroExCalls.exec(swapCall.data, account, settler);
        }
        return (false, leg);
    }

    /// @dev A buy (USDC to a stock), a sell (a stock to USDC) or a switch (a stock to another), allowed by the mode.
    function _checkKind(bytes memory config, Leg memory leg)
        private
        view
        returns (bool ok, uint256 stockIndex, uint256 usdcIn)
    {
        (bool inIsStock,) = TradeConfig.stockIndex(config, leg.tokenIn);
        (bool outIsStock, uint256 outIndex) = TradeConfig.stockIndex(config, leg.tokenOut);
        uint8 mode = TradeConfig.mode(config);

        if (leg.tokenIn == USDC && outIsStock) {
            if (mode == TradeConfig.SELL) return (false, 0, 0);
            return (true, outIndex, leg.amountIn);
        }
        if (inIsStock && leg.tokenOut == USDC) return (mode != TradeConfig.BUY, 0, 0);
        if (inIsStock && outIsStock) return (mode != TradeConfig.BUY && mode != TradeConfig.SELL, 0, 0);
        return (false, 0, 0);
    }

    /// @dev Charges `buys` to `agent`'s day of its stated time, failing past `budget` or without a stated time.
    function _chargeDay(bytes32 agent, ERC4337.PackedUserOperation calldata userOp, uint256 buys, uint256 budget)
        private
        returns (uint256)
    {
        if (buys == 0) return VALIDATION_SUCCESS;

        (bool hasTime, uint256 time) = UserOpCalls.timestamp(userOp.callData);
        if (!hasTime) return VALIDATION_FAILED;

        bytes32 counter = _dayCounter(agent, msg.sender);
        uint256 index = Period.index(DAY, time);
        (uint256 latest, uint256 used) = _unpack($counters[counter][userOp.sender]);
        // A later day already charged can't be the EntryPoint's present; it would reject the operation's bounds.
        if (latest > index) return VALIDATION_FAILED;
        if (latest < index) used = 0;
        if (used > budget || buys > budget - used) return VALIDATION_FAILED;

        $counters[counter][userOp.sender] = (index << AMOUNT_BITS) | (used + buys);
        return Period.bounds(DAY, time);
    }

    function _config(bytes32 id, address multiplexer, address account) private view returns (bytes memory) {
        address pointer = $configs[PolicyStorage.configKey(id, multiplexer)][account];
        if (pointer == address(0)) revert PolicyNotInitialized(id, multiplexer, account);
        return ConfigStore.load(pointer);
    }

    function _dayCounter(bytes32 agent, address multiplexer) private pure returns (bytes32) {
        return keccak256(abi.encode(PolicyStorage.configKey(agent, multiplexer), DAILY_BUYS, DAY));
    }

    function _unpack(uint256 word) private pure returns (uint256 index, uint256 used) {
        return (word >> AMOUNT_BITS, word & AMOUNT_MASK);
    }
}
