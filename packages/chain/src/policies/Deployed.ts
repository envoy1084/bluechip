/**
 * bluechip's onchain policies: their addresses and ABIs. Written by `node scripts/bin.ts contracts build` from the
 * Foundry build in `contracts/`; do not edit.
 *
 * @since 0.0.0
 */
import type { Address } from "viem"

/**
 * `RecoveryDelayPolicy` (`bluechip.recovery-delay-policy.v2`): its address on Base and the devnet.
 *
 * @stability unstable
 * @category contracts
 * @since 0.0.0
 */
export const recoveryDelayPolicy: Address = "0x467E956467174D15Cd44CdB078bfDC1E49e8Db8c"

/**
 * `RecoveryDelayPolicy`'s ABI.
 *
 * @stability unstable
 * @category abis
 * @since 0.0.0
 */
export const recoveryDelayPolicyAbi = [
  {
    "type": "constructor",
    "inputs": [{ "name": "multiplexer", "type": "address", "internalType": "address" }],
    "stateMutability": "nonpayable"
  },
  {
    "type": "function",
    "name": "DELAY",
    "inputs": [],
    "outputs": [{ "name": "", "type": "uint256", "internalType": "uint256" }],
    "stateMutability": "view"
  },
  {
    "type": "function",
    "name": "MULTIPLEXER",
    "inputs": [],
    "outputs": [{ "name": "", "type": "address", "internalType": "address" }],
    "stateMutability": "view"
  },
  {
    "type": "function",
    "name": "WINDOW",
    "inputs": [],
    "outputs": [{ "name": "", "type": "uint256", "internalType": "uint256" }],
    "stateMutability": "view"
  },
  {
    "type": "function",
    "name": "callHash",
    "inputs": [{ "name": "target", "type": "address", "internalType": "address" }, {
      "name": "data",
      "type": "bytes",
      "internalType": "bytes"
    }],
    "outputs": [{ "name": "", "type": "bytes32", "internalType": "bytes32" }],
    "stateMutability": "pure"
  },
  {
    "type": "function",
    "name": "cancel",
    "inputs": [{ "name": "callHashes", "type": "bytes32[]", "internalType": "bytes32[]" }],
    "outputs": [],
    "stateMutability": "nonpayable"
  },
  {
    "type": "function",
    "name": "checkAction",
    "inputs": [
      { "name": "id", "type": "bytes32", "internalType": "bytes32" },
      { "name": "account", "type": "address", "internalType": "address" },
      { "name": "target", "type": "address", "internalType": "address" },
      { "name": "value", "type": "uint256", "internalType": "uint256" },
      { "name": "data", "type": "bytes", "internalType": "bytes" }
    ],
    "outputs": [{ "name": "", "type": "uint256", "internalType": "uint256" }],
    "stateMutability": "nonpayable"
  },
  {
    "type": "function",
    "name": "initializeWithMultiplexer",
    "inputs": [{ "name": "account", "type": "address", "internalType": "address" }, {
      "name": "configId",
      "type": "bytes32",
      "internalType": "bytes32"
    }, { "name": "initData", "type": "bytes", "internalType": "bytes" }],
    "outputs": [],
    "stateMutability": "nonpayable"
  },
  {
    "type": "function",
    "name": "request",
    "inputs": [{ "name": "callHashes", "type": "bytes32[]", "internalType": "bytes32[]" }],
    "outputs": [],
    "stateMutability": "nonpayable"
  },
  {
    "type": "function",
    "name": "requestedAt",
    "inputs": [{ "name": "account", "type": "address", "internalType": "address" }, {
      "name": "hash",
      "type": "bytes32",
      "internalType": "bytes32"
    }],
    "outputs": [{ "name": "", "type": "uint256", "internalType": "uint256" }],
    "stateMutability": "view"
  },
  {
    "type": "function",
    "name": "supportsInterface",
    "inputs": [{ "name": "interfaceId", "type": "bytes4", "internalType": "bytes4" }],
    "outputs": [{ "name": "", "type": "bool", "internalType": "bool" }],
    "stateMutability": "pure"
  },
  {
    "type": "event",
    "name": "PolicySet",
    "inputs": [{ "name": "id", "type": "bytes32", "indexed": false, "internalType": "bytes32" }, {
      "name": "multiplexer",
      "type": "address",
      "indexed": false,
      "internalType": "address"
    }, { "name": "account", "type": "address", "indexed": false, "internalType": "address" }],
    "anonymous": false
  },
  {
    "type": "event",
    "name": "RecoveryCancelled",
    "inputs": [{ "name": "account", "type": "address", "indexed": true, "internalType": "address" }, {
      "name": "callHash",
      "type": "bytes32",
      "indexed": true,
      "internalType": "bytes32"
    }],
    "anonymous": false
  },
  {
    "type": "event",
    "name": "RecoveryRequested",
    "inputs": [{ "name": "account", "type": "address", "indexed": true, "internalType": "address" }, {
      "name": "callHash",
      "type": "bytes32",
      "indexed": true,
      "internalType": "bytes32"
    }],
    "anonymous": false
  },
  {
    "type": "event",
    "name": "RecoveryUsed",
    "inputs": [{ "name": "account", "type": "address", "indexed": true, "internalType": "address" }, {
      "name": "callHash",
      "type": "bytes32",
      "indexed": true,
      "internalType": "bytes32"
    }],
    "anonymous": false
  },
  { "type": "error", "name": "NoMultiplexer", "inputs": [] },
  {
    "type": "error",
    "name": "PolicyNotInitialized",
    "inputs": [{ "name": "id", "type": "bytes32", "internalType": "bytes32" }, {
      "name": "multiplexer",
      "type": "address",
      "internalType": "address"
    }, { "name": "account", "type": "address", "internalType": "address" }]
  },
  { "type": "error", "name": "UnexpectedConfiguration", "inputs": [] }
] as const

/**
 * `TradeGuard` (`bluechip.trade-guard.v2`): its address on Base and the devnet.
 *
 * @stability unstable
 * @category contracts
 * @since 0.0.0
 */
export const tradeGuard: Address = "0xe20B093c8304c58a69975F2357Ee815f905eD6CF"

/**
 * `TradeGuard`'s ABI.
 *
 * @stability unstable
 * @category abis
 * @since 0.0.0
 */
export const tradeGuardAbi = [
  {
    "type": "constructor",
    "inputs": [{ "name": "usdc", "type": "address", "internalType": "address" }, {
      "name": "sequencerFeed",
      "type": "address",
      "internalType": "address"
    }, { "name": "sequencerGrace", "type": "uint256", "internalType": "uint256" }],
    "stateMutability": "nonpayable"
  },
  {
    "type": "function",
    "name": "SEQUENCER_FEED",
    "inputs": [],
    "outputs": [{ "name": "", "type": "address", "internalType": "address" }],
    "stateMutability": "view"
  },
  {
    "type": "function",
    "name": "SEQUENCER_GRACE",
    "inputs": [],
    "outputs": [{ "name": "", "type": "uint256", "internalType": "uint256" }],
    "stateMutability": "view"
  },
  {
    "type": "function",
    "name": "USDC",
    "inputs": [],
    "outputs": [{ "name": "", "type": "address", "internalType": "address" }],
    "stateMutability": "view"
  },
  {
    "type": "function",
    "name": "configOf",
    "inputs": [{ "name": "id", "type": "bytes32", "internalType": "bytes32" }, {
      "name": "multiplexer",
      "type": "address",
      "internalType": "address"
    }, { "name": "account", "type": "address", "internalType": "address" }],
    "outputs": [{ "name": "", "type": "address", "internalType": "address" }],
    "stateMutability": "view"
  },
  {
    "type": "function",
    "name": "initializeWithMultiplexer",
    "inputs": [{ "name": "account", "type": "address", "internalType": "address" }, {
      "name": "id",
      "type": "bytes32",
      "internalType": "bytes32"
    }, { "name": "initData", "type": "bytes", "internalType": "bytes" }],
    "outputs": [],
    "stateMutability": "nonpayable"
  },
  {
    "type": "function",
    "name": "postCheck",
    "inputs": [{ "name": "id", "type": "bytes32", "internalType": "bytes32" }, {
      "name": "account",
      "type": "address",
      "internalType": "address"
    }, { "name": "context", "type": "bytes", "internalType": "bytes" }],
    "outputs": [],
    "stateMutability": "nonpayable"
  },
  {
    "type": "function",
    "name": "preCheck",
    "inputs": [{ "name": "id", "type": "bytes32", "internalType": "bytes32" }, {
      "name": "account",
      "type": "address",
      "internalType": "address"
    }, { "name": "execData", "type": "bytes", "internalType": "bytes" }],
    "outputs": [{ "name": "context", "type": "bytes", "internalType": "bytes" }],
    "stateMutability": "nonpayable"
  },
  {
    "type": "function",
    "name": "slippageLedger",
    "inputs": [{ "name": "agent", "type": "bytes32", "internalType": "bytes32" }, {
      "name": "multiplexer",
      "type": "address",
      "internalType": "address"
    }, { "name": "account", "type": "address", "internalType": "address" }],
    "outputs": [{ "name": "used", "type": "uint256", "internalType": "uint256" }, {
      "name": "updatedAt",
      "type": "uint256",
      "internalType": "uint256"
    }],
    "stateMutability": "view"
  },
  {
    "type": "function",
    "name": "supportsInterface",
    "inputs": [{ "name": "interfaceId", "type": "bytes4", "internalType": "bytes4" }],
    "outputs": [{ "name": "", "type": "bool", "internalType": "bool" }],
    "stateMutability": "pure"
  },
  {
    "type": "event",
    "name": "PolicySet",
    "inputs": [{ "name": "id", "type": "bytes32", "indexed": false, "internalType": "bytes32" }, {
      "name": "multiplexer",
      "type": "address",
      "indexed": false,
      "internalType": "address"
    }, { "name": "account", "type": "address", "indexed": false, "internalType": "address" }],
    "anonymous": false
  },
  {
    "type": "error",
    "name": "AboveFloor",
    "inputs": [{ "name": "token", "type": "address", "internalType": "address" }]
  },
  {
    "type": "error",
    "name": "AllowanceLeft",
    "inputs": [{ "name": "token", "type": "address", "internalType": "address" }, {
      "name": "spender",
      "type": "address",
      "internalType": "address"
    }]
  },
  { "type": "error", "name": "CashWithoutStock", "inputs": [] },
  {
    "type": "error",
    "name": "InvalidMarket",
    "inputs": [{ "name": "token", "type": "address", "internalType": "address" }]
  },
  { "type": "error", "name": "InvalidMode", "inputs": [{ "name": "mode", "type": "uint8", "internalType": "uint8" }] },
  { "type": "error", "name": "InvalidPriceAges", "inputs": [] },
  { "type": "error", "name": "InvalidRule", "inputs": [{ "name": "kind", "type": "uint8", "internalType": "uint8" }] },
  {
    "type": "error",
    "name": "InvalidScope",
    "inputs": [{ "name": "scope", "type": "uint8", "internalType": "uint8" }]
  },
  { "type": "error", "name": "LosesValue", "inputs": [] },
  { "type": "error", "name": "MissingRule", "inputs": [{ "name": "kind", "type": "uint8", "internalType": "uint8" }] },
  { "type": "error", "name": "NoCashSide", "inputs": [] },
  { "type": "error", "name": "NoProgress", "inputs": [] },
  {
    "type": "error",
    "name": "NotAllowedStock",
    "inputs": [{ "name": "token", "type": "address", "internalType": "address" }]
  },
  { "type": "error", "name": "NotNeeded", "inputs": [] },
  { "type": "error", "name": "OverSlippageBudget", "inputs": [] },
  {
    "type": "error",
    "name": "OverStockCap",
    "inputs": [{ "name": "token", "type": "address", "internalType": "address" }]
  },
  {
    "type": "error",
    "name": "OverTradeSize",
    "inputs": [{ "name": "token", "type": "address", "internalType": "address" }]
  },
  {
    "type": "error",
    "name": "Overshoots",
    "inputs": [{ "name": "asset", "type": "address", "internalType": "address" }]
  },
  {
    "type": "error",
    "name": "PausedTradingOff",
    "inputs": [{ "name": "token", "type": "address", "internalType": "address" }]
  },
  {
    "type": "error",
    "name": "PolicyNotInitialized",
    "inputs": [{ "name": "id", "type": "bytes32", "internalType": "bytes32" }, {
      "name": "multiplexer",
      "type": "address",
      "internalType": "address"
    }, { "name": "account", "type": "address", "internalType": "address" }]
  },
  {
    "type": "error",
    "name": "PricesStale",
    "inputs": [{ "name": "token", "type": "address", "internalType": "address" }]
  },
  {
    "type": "error",
    "name": "ReadFailed",
    "inputs": [{ "name": "target", "type": "address", "internalType": "address" }]
  },
  {
    "type": "error",
    "name": "ScopeTooNarrow",
    "inputs": [{ "name": "kind", "type": "uint8", "internalType": "uint8" }]
  },
  { "type": "error", "name": "SequencerDown", "inputs": [] },
  { "type": "error", "name": "TooManyMarkets", "inputs": [] },
  {
    "type": "error",
    "name": "TooSmall",
    "inputs": [{ "name": "token", "type": "address", "internalType": "address" }]
  },
  { "type": "error", "name": "UnderCashReserve", "inputs": [] },
  { "type": "error", "name": "UnfairPrice", "inputs": [] },
  {
    "type": "error",
    "name": "UnsupportedCallType",
    "inputs": [{ "name": "callType", "type": "bytes1", "internalType": "bytes1" }]
  },
  {
    "type": "error",
    "name": "UnsupportedVersion",
    "inputs": [{ "name": "version", "type": "uint8", "internalType": "uint8" }]
  },
  {
    "type": "error",
    "name": "WrongDirection",
    "inputs": [{ "name": "token", "type": "address", "internalType": "address" }]
  },
  { "type": "error", "name": "WrongWay", "inputs": [{ "name": "asset", "type": "address", "internalType": "address" }] }
] as const

/**
 * `TradePolicy` (`bluechip.trade-policy.v1`): its address on Base and the devnet.
 *
 * @stability unstable
 * @category contracts
 * @since 0.0.0
 */
export const tradePolicy: Address = "0x1D9021C28eD76f0F8aA3B4Db35F80aEb4E5C1e1D"

/**
 * `TradePolicy`'s ABI.
 *
 * @stability unstable
 * @category abis
 * @since 0.0.0
 */
export const tradePolicyAbi = [
  {
    "type": "constructor",
    "inputs": [{ "name": "usdc", "type": "address", "internalType": "address" }],
    "stateMutability": "nonpayable"
  },
  {
    "type": "function",
    "name": "DAY",
    "inputs": [],
    "outputs": [{ "name": "", "type": "uint256", "internalType": "uint256" }],
    "stateMutability": "view"
  },
  {
    "type": "function",
    "name": "USDC",
    "inputs": [],
    "outputs": [{ "name": "", "type": "address", "internalType": "address" }],
    "stateMutability": "view"
  },
  {
    "type": "function",
    "name": "checkUserOpPolicy",
    "inputs": [{ "name": "id", "type": "bytes32", "internalType": "bytes32" }, {
      "name": "userOp",
      "type": "tuple",
      "internalType": "struct ERC4337.PackedUserOperation",
      "components": [
        { "name": "sender", "type": "address", "internalType": "address" },
        { "name": "nonce", "type": "uint256", "internalType": "uint256" },
        { "name": "initCode", "type": "bytes", "internalType": "bytes" },
        { "name": "callData", "type": "bytes", "internalType": "bytes" },
        { "name": "accountGasLimits", "type": "bytes32", "internalType": "bytes32" },
        { "name": "preVerificationGas", "type": "uint256", "internalType": "uint256" },
        { "name": "gasFees", "type": "bytes32", "internalType": "bytes32" },
        { "name": "paymasterAndData", "type": "bytes", "internalType": "bytes" },
        { "name": "signature", "type": "bytes", "internalType": "bytes" }
      ]
    }],
    "outputs": [{ "name": "", "type": "uint256", "internalType": "uint256" }],
    "stateMutability": "nonpayable"
  },
  {
    "type": "function",
    "name": "configOf",
    "inputs": [{ "name": "id", "type": "bytes32", "internalType": "bytes32" }, {
      "name": "multiplexer",
      "type": "address",
      "internalType": "address"
    }, { "name": "account", "type": "address", "internalType": "address" }],
    "outputs": [{ "name": "", "type": "address", "internalType": "address" }],
    "stateMutability": "view"
  },
  {
    "type": "function",
    "name": "initializeWithMultiplexer",
    "inputs": [{ "name": "account", "type": "address", "internalType": "address" }, {
      "name": "configId",
      "type": "bytes32",
      "internalType": "bytes32"
    }, { "name": "initData", "type": "bytes", "internalType": "bytes" }],
    "outputs": [],
    "stateMutability": "nonpayable"
  },
  {
    "type": "function",
    "name": "spent",
    "inputs": [
      { "name": "id", "type": "bytes32", "internalType": "bytes32" },
      { "name": "multiplexer", "type": "address", "internalType": "address" },
      { "name": "account", "type": "address", "internalType": "address" },
      { "name": "time", "type": "uint256", "internalType": "uint256" }
    ],
    "outputs": [{ "name": "", "type": "uint256", "internalType": "uint256" }],
    "stateMutability": "view"
  },
  {
    "type": "function",
    "name": "supportsInterface",
    "inputs": [{ "name": "interfaceId", "type": "bytes4", "internalType": "bytes4" }],
    "outputs": [{ "name": "", "type": "bool", "internalType": "bool" }],
    "stateMutability": "pure"
  },
  {
    "type": "event",
    "name": "PolicySet",
    "inputs": [{ "name": "id", "type": "bytes32", "indexed": false, "internalType": "bytes32" }, {
      "name": "multiplexer",
      "type": "address",
      "indexed": false,
      "internalType": "address"
    }, { "name": "account", "type": "address", "indexed": false, "internalType": "address" }],
    "anonymous": false
  },
  {
    "type": "error",
    "name": "InvalidMaxPairs",
    "inputs": [{ "name": "maxPairs", "type": "uint8", "internalType": "uint8" }]
  },
  { "type": "error", "name": "InvalidMode", "inputs": [{ "name": "mode", "type": "uint8", "internalType": "uint8" }] },
  {
    "type": "error",
    "name": "InvalidPool",
    "inputs": [{ "name": "tokenA", "type": "address", "internalType": "address" }, {
      "name": "tokenB",
      "type": "address",
      "internalType": "address"
    }, { "name": "tickSpacing", "type": "int24", "internalType": "int24" }]
  },
  {
    "type": "error",
    "name": "InvalidStock",
    "inputs": [{ "name": "stock", "type": "address", "internalType": "address" }]
  },
  {
    "type": "error",
    "name": "InvalidVenue",
    "inputs": [{ "name": "target", "type": "address", "internalType": "address" }]
  },
  { "type": "error", "name": "LimitTooLarge", "inputs": [] },
  {
    "type": "error",
    "name": "PolicyNotInitialized",
    "inputs": [{ "name": "id", "type": "bytes32", "internalType": "bytes32" }, {
      "name": "multiplexer",
      "type": "address",
      "internalType": "address"
    }, { "name": "account", "type": "address", "internalType": "address" }]
  },
  { "type": "error", "name": "TooManyEntries", "inputs": [] },
  {
    "type": "error",
    "name": "UnsupportedCallType",
    "inputs": [{ "name": "callType", "type": "bytes1", "internalType": "bytes1" }]
  },
  {
    "type": "error",
    "name": "UnsupportedVersion",
    "inputs": [{ "name": "version", "type": "uint8", "internalType": "uint8" }]
  }
] as const
