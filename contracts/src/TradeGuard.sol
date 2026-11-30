// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {LibBit} from "solady/utils/LibBit.sol";

import {ExecutionPolicyBase} from "namera/hooks/ExecutionPolicyBase.sol";
import {PolicyStorage} from "namera/policies/lib/PolicyStorage.sol";
import {UserOpCalls} from "namera/policies/lib/UserOpCalls.sol";

import {ConfigStore} from "./lib/ConfigStore.sol";
import {GuardConfig} from "./lib/GuardConfig.sol";
import {Outcome} from "./lib/Outcome.sol";
import {TokenReads} from "./lib/TokenReads.sol";
import {Valuation} from "./lib/Valuation.sol";
import {CashReserve} from "./rules/CashReserve.sol";
import {FairPrice} from "./rules/FairPrice.sol";
import {Rebalance} from "./rules/Rebalance.sol";
import {SlippageBudget} from "./rules/SlippageBudget.sol";
import {StockCap} from "./rules/StockCap.sol";
import {StopLossFloor} from "./rules/StopLossFloor.sol";
import {TradeSize} from "./rules/TradeSize.sol";

/// @title TradeGuard
/// @notice bluechip's execution policy for an agent's session, run by Namera's `SessionHook` around each operation. It
/// measures what the operation did to the account's balances, checks the moves (allowed stocks, the agent's direction,
/// paid for in USDC), values them at Chainlink's prices, runs the agent's rules, and requires every approval the
/// operation made to be spent to 0.
/// @dev The configuration (`GuardConfig`, signed by the owner when the agent is locked: no admin key) is content-addressed
/// (`ConfigStore`): deploying it at configure is execution-only, so the guard is configured by an owner operation
/// installing or updating the session, never in enable mode. Its scope decides what is read: in the traded scope only
/// the stocks the agent trades and Chainlink only for those that moved (enough for trade rules, since validation lets
/// nothing else leave the account); in the portfolio scope every valued stock, as rules about the whole portfolio need.
/// The rules are internal libraries (`src/rules/`), so running one is a jump, not a call.
///
/// `postCheck` works from the context `preCheck` returned: the configuration, the balances before and the approvals,
/// packed. `SessionHook` checks the context's hash between the two, and a caller handing in another context could only
/// write its own state (the slippage ledger is keyed by the caller), so the configuration is loaded once.
contract TradeGuard is ExecutionPolicyBase {
    /// @notice Base's sequencer was down, or came back less than the grace period ago: prices can't be trusted.
    error SequencerDown();
    /// @notice The operation left an allowance of `token` to `spender`: a route took less than it was approved for.
    error AllowanceLeft(address token, address spender);
    /// @notice USDC left the account and no stock the guard reads arrived or left: a route paid someone else.
    error CashWithoutStock();

    bytes4 internal constant APPROVE = 0x095ea7b3;
    uint256 internal constant APPROVE_LENGTH = 4 + 2 * 32;

    address public immutable USDC;
    /// @notice Chainlink's L2 sequencer uptime feed (answer 0 while up, `startedAt` when that last changed).
    address public immutable SEQUENCER_FEED;
    uint256 public immutable SEQUENCER_GRACE;

    /// @dev The data contract holding each session's configuration, per account.
    mapping(bytes32 key => mapping(address account => address pointer)) internal $configs;
    /// @dev Each agent's slippage ledger per account: `updatedAt << 128 | used`.
    mapping(bytes32 key => mapping(address account => uint256 ledger)) internal $ledgers;

    // Deployed only by the deploy script, with the network's addresses: the CREATE2 address fixes them.
    // forge-lint: disable-next-line(missing-zero-check)
    constructor(address usdc, address sequencerFeed, uint256 sequencerGrace) {
        USDC = usdc;
        SEQUENCER_FEED = sequencerFeed;
        SEQUENCER_GRACE = sequencerGrace;
    }

    /// @notice The data contract holding the configuration `id` that `multiplexer` set for `account`, or 0.
    function configOf(bytes32 id, address multiplexer, address account) external view returns (address) {
        return $configs[PolicyStorage.configKey(id, multiplexer)][account];
    }

    /// @notice What `account`'s agent has lost to prices under `multiplexer`, as of when its ledger was last written.
    function slippageLedger(bytes32 agent, address multiplexer, address account)
        external
        view
        returns (uint256 used, uint256 updatedAt)
    {
        uint256 word = $ledgers[PolicyStorage.configKey(agent, multiplexer)][account];
        return (word & type(uint128).max, word >> 128);
    }

    /// @dev `initData` is `abi.encode(GuardConfig.Init)`.
    function _configure(bytes32 id, address multiplexer, address account, bytes calldata initData) internal override {
        $configs[PolicyStorage.configKey(id, multiplexer)][account] =
            ConfigStore.store(GuardConfig.pack(initData, USDC));
    }

    /// @dev The context: `uint16` the configuration's length, the configuration, a word per balance read before the
    /// calls (USDC, then each market's; 0 for one the traded scope doesn't read), then a word per approved token and a
    /// word per its spender.
    function _preCheck(bytes32 id, address multiplexer, address account, bytes calldata execData)
        internal
        view
        override
        returns (bytes memory)
    {
        bytes memory config = _stored(id, multiplexer, account);

        uint256[] memory balances = new uint256[](GuardConfig.marketCount(config) + 1);
        balances[0] = TokenReads.balanceOf(USDC, account);
        for (uint256 left = GuardConfig.marketsRead(config); left != 0; left &= left - 1) {
            uint256 i = LibBit.ffs(left);
            (address token,) = GuardConfig.market(config, i);
            balances[i + 1] = TokenReads.balanceOf(token, account);
        }

        (address[] memory tokens, address[] memory spenders) = _approvals(execData, account);
        // The configuration is at most 50 + 32 × 40 bytes and a rule body per kind, under 2¹⁶; the context is a layout
        // only `_postCheck` reads back, never hashed for its parts.
        // forge-lint: disable-next-line(unsafe-typecast, encode-packed-collision)
        return abi.encodePacked(uint16(config.length), config, balances, tokens, spenders);
    }

    function _postCheck(bytes32, address multiplexer, address account, bytes calldata context) internal override {
        uint256 balancesStart = 2 + uint16(bytes2(context[:2]));
        bytes memory config = context[2:balancesStart];
        uint256 approvalsStart = balancesStart + 32 * (GuardConfig.marketCount(config) + 1);

        bytes calldata approvals = context[approvalsStart:];
        uint256 approvalCount = approvals.length / 64;
        for (uint256 i = 0; i < approvalCount; ++i) {
            address token = _address(approvals, i);
            address spender = _address(approvals, approvalCount + i);
            if (TokenReads.allowance(token, account, spender) != 0) revert AllowanceLeft(token, spender);
        }

        (bool stockMoved, Outcome.Input memory input) = _measure(config, account, context[balancesStart:approvalsStart]);
        // An operation that moved no stock has nothing for the rules to judge, unless USDC left: no agent operation
        // pays out cash for nothing (gas paid in USDC is the paymaster's, after the operation), so a route that did,
        // through a venue validation can't read inside, is refused here.
        if (!stockMoved) {
            if (input.cashAfter < input.cashBefore) revert CashWithoutStock();
            return;
        }

        _checkSequencer();
        _price(config, input);
        (, Valuation memory valuation) = Outcome.value(input);
        _runRules(config, valuation, PolicyStorage.configKey(GuardConfig.agent(config), multiplexer), account);
    }

    /// @dev The balances after the calls against those before (a word each, as the context packs them), as `Outcome`'s
    /// input: the stocks held or moved in the portfolio scope (one never held is worth nothing either side), only those
    /// that moved in the traded scope; and whether any stock moved. Prices are left to `_price`.
    function _measure(bytes memory config, address account, bytes calldata balancesBefore)
        private
        view
        returns (bool moved, Outcome.Input memory input)
    {
        bool traded = GuardConfig.scope(config) == GuardConfig.TRADED;
        uint256 markets = GuardConfig.marketCount(config);
        uint256 tradable = GuardConfig.tradable(config);
        input.mode = GuardConfig.mode(config);
        input.prices = GuardConfig.prices(config);
        input.cashBefore = _word(balancesBefore, 0);
        input.cashAfter = TokenReads.balanceOf(USDC, account);
        input.time = block.timestamp;

        // Room for a pointer per market, without the zeroed struct `new` would build for each: every slot used is set
        // below, and the length is cut to those.
        Outcome.Stock[] memory stocks;
        assembly ("memory-safe") {
            stocks := mload(0x40)
            mstore(stocks, markets)
            mstore(0x40, add(stocks, shl(5, add(markets, 1))))
        }
        uint256 judged = 0;
        for (uint256 left = GuardConfig.marketsRead(config); left != 0; left &= left - 1) {
            uint256 i = LibBit.ffs(left);
            (address token,) = GuardConfig.market(config, i);
            uint256 afterward = TokenReads.balanceOf(token, account);
            uint256 previous = _word(balancesBefore, i + 1);
            if (afterward != previous) moved = true;
            if (traded ? afterward == previous : afterward == 0 && previous == 0) continue;
            stocks[judged++] = Outcome.Stock({
                index: i,
                token: token,
                allowed: (tradable >> i) & 1 == 1,
                before: previous,
                afterward: afterward,
                price: 0,
                updatedAt: 0
            });
        }
        assembly ("memory-safe") {
            mstore(stocks, judged)
        }
        input.stocks = stocks;
    }

    /// @dev Chainlink's price for every stock judged: each was held before or after.
    function _price(bytes memory config, Outcome.Input memory input) private view {
        for (uint256 i = 0; i < input.stocks.length; ++i) {
            Outcome.Stock memory stock = input.stocks[i];
            (, address feed) = GuardConfig.market(config, stock.index);
            (stock.price,, stock.updatedAt) = TokenReads.latestRound(feed);
        }
    }

    /// @dev The agent's rules, in the order the owner listed them; the first broken one reverts with its own error.
    function _runRules(bytes memory config, Valuation memory valuation, bytes32 key, address account) private {
        uint256 offset = GuardConfig.firstRule(config);
        uint256 rules = GuardConfig.ruleCount(config);
        for (uint256 i = 0; i < rules; ++i) {
            (uint8 kind, uint256 next) = GuardConfig.ruleAt(config, offset);
            if (kind == GuardConfig.TRADE_SIZE) {
                TradeSize.check(valuation, GuardConfig.tradeSize(config, offset));
            } else if (kind == GuardConfig.FAIR_PRICE) {
                FairPrice.check(valuation, GuardConfig.fairPrice(config, offset));
            } else if (kind == GuardConfig.STOCK_CAP) {
                StockCap.check(valuation, GuardConfig.stockCap(config, offset));
            } else if (kind == GuardConfig.CASH_RESERVE) {
                CashReserve.check(valuation, GuardConfig.cashReserve(config, offset));
            } else if (kind == GuardConfig.STOP_LOSS_FLOOR) {
                StopLossFloor.check(valuation, GuardConfig.stopLossFloor(config, offset));
            } else if (kind == GuardConfig.REBALANCE) {
                Rebalance.check(valuation, GuardConfig.rebalance(config, offset));
            } else if (valuation.lost != 0) {
                // Written only when the operation lost something: each write decays the whole ledger and rounds up,
                // so rewriting it on every lossless trade would compound the decay and slow it past the window.
                uint256 ledger = $ledgers[key][account];
                uint256 used = SlippageBudget.charge(
                    ledger & type(uint128).max, ledger >> 128, valuation, GuardConfig.slippageBudget(config, offset)
                );
                $ledgers[key][account] = (valuation.time << 128) | used;
            }
            offset = next;
        }
    }

    /// @dev The tokens and spenders of every `approve` the operation makes. B20's `permit` takes only ECDSA signatures,
    /// which a smart account can't give, so a stock's allowances change only by the account's own `approve`. USDC's
    /// `permit` also takes ERC-1271 signatures: the agent's session may sign one only for Circle's paymaster, capped
    /// at a dollar (`Session.ts`), so those allowances stay outside this check by design. Widening what the session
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
            // The selector: the data's first 4 bytes.
            // forge-lint: disable-next-line(unsafe-typecast)
            if (data.length != APPROVE_LENGTH || bytes4(data) != APPROVE) continue;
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

    function _stored(bytes32 id, address multiplexer, address account) private view returns (bytes memory) {
        address pointer = $configs[PolicyStorage.configKey(id, multiplexer)][account];
        if (pointer == address(0)) revert PolicyNotInitialized(id, multiplexer, account);
        return ConfigStore.load(pointer);
    }

    /// @dev The `index`th word of `data`.
    function _word(bytes calldata data, uint256 index) private pure returns (uint256) {
        return uint256(bytes32(data[32 * index:32 * index + 32]));
    }

    /// @dev The address in the `index`th word of `data`: its low 20 bytes, as `abi.encodePacked` pads an `address[]`.
    function _address(bytes calldata data, uint256 index) private pure returns (address) {
        return address(bytes20(data[32 * index + 12:32 * index + 32]));
    }

    function _checkSequencer() private view {
        (int256 answer, uint256 startedAt,) = TokenReads.latestRound(SEQUENCER_FEED);
        // A `startedAt` of 0 is a round the feed never filled: nothing says how long the sequencer has been up.
        // The grace is an hour: a sequencer's few seconds of timestamp leeway don't matter.
        // forge-lint: disable-next-line(block-timestamp)
        if (answer != 0 || startedAt == 0 || block.timestamp - startedAt <= SEQUENCER_GRACE) revert SequencerDown();
    }
}
