/**
 * bluechip's onchain policies: their addresses and ABIs. Written by `node scripts/bin.ts contracts build` from the
 * Foundry build in `contracts/`; do not edit.
 *
 * @since 0.0.0
 */
import type { Address } from "viem"

/**
 * `AgentConfigs` (`bluechip.agent-configs.v0`): its address on Base and the devnet.
 *
 * @stability unstable
 * @category contracts
 * @since 0.0.0
 */
export const agentConfigs: Address = "0x80AcddE695187A91752B8907c34329B591017d59"

/**
 * `AgentConfigs`'s ABI.
 *
 * @stability unstable
 * @category abis
 * @since 0.0.0
 */
export const agentConfigsAbi = [
  {
    "type": "constructor",
    "inputs": [{ "name": "catalogs", "type": "address", "internalType": "contract Catalogs" }],
    "stateMutability": "nonpayable"
  },
  {
    "type": "function",
    "name": "CATALOGS",
    "inputs": [],
    "outputs": [{ "name": "", "type": "address", "internalType": "contract Catalogs" }],
    "stateMutability": "view"
  },
  {
    "type": "function",
    "name": "addressOf",
    "inputs": [{ "name": "initData", "type": "bytes", "internalType": "bytes" }],
    "outputs": [{ "name": "config", "type": "address", "internalType": "address" }],
    "stateMutability": "view"
  },
  {
    "type": "function",
    "name": "carryOf",
    "inputs": [{ "name": "initData", "type": "bytes", "internalType": "bytes" }],
    "outputs": [{
      "name": "",
      "type": "tuple",
      "internalType": "struct AgentConfig.Carry",
      "components": [{ "name": "fromGuard", "type": "address", "internalType": "address" }, {
        "name": "fromHook",
        "type": "address",
        "internalType": "address"
      }, {
        "name": "ruleSets",
        "type": "tuple[]",
        "internalType": "struct AgentConfig.RuleSetCarry[]",
        "components": [{ "name": "from", "type": "address", "internalType": "address" }, {
          "name": "to",
          "type": "address",
          "internalType": "address"
        }]
      }]
    }],
    "stateMutability": "pure"
  },
  {
    "type": "function",
    "name": "publish",
    "inputs": [{ "name": "initData", "type": "bytes", "internalType": "bytes" }],
    "outputs": [{ "name": "config", "type": "address", "internalType": "address" }],
    "stateMutability": "nonpayable"
  },
  {
    "type": "function",
    "name": "termsOf",
    "inputs": [{ "name": "config", "type": "address", "internalType": "address" }],
    "outputs": [{ "name": "", "type": "bytes32", "internalType": "bytes32" }],
    "stateMutability": "view"
  },
  {
    "type": "error",
    "name": "CatalogNotPublished",
    "inputs": [{ "name": "catalog", "type": "address", "internalType": "address" }]
  },
  {
    "type": "error",
    "name": "InvalidMaxLegs",
    "inputs": [{ "name": "maxLegs", "type": "uint8", "internalType": "uint8" }]
  },
  { "type": "error", "name": "InvalidMode", "inputs": [{ "name": "mode", "type": "uint8", "internalType": "uint8" }] },
  { "type": "error", "name": "InvalidPriceAges", "inputs": [] },
  {
    "type": "error",
    "name": "InvalidRuleSet",
    "inputs": [{ "name": "ruleSet", "type": "address", "internalType": "address" }]
  },
  {
    "type": "error",
    "name": "InvalidScope",
    "inputs": [{ "name": "scope", "type": "uint8", "internalType": "uint8" }]
  },
  {
    "type": "error",
    "name": "InvalidTradable",
    "inputs": [{ "name": "tradable", "type": "uint64", "internalType": "uint64" }]
  },
  { "type": "error", "name": "LossUnbounded", "inputs": [] },
  {
    "type": "error",
    "name": "NeedsNotMet",
    "inputs": [{ "name": "ruleSet", "type": "address", "internalType": "address" }, {
      "name": "needs",
      "type": "uint256",
      "internalType": "uint256"
    }]
  },
  {
    "type": "error",
    "name": "NotARuleSet",
    "inputs": [{ "name": "ruleSet", "type": "address", "internalType": "address" }]
  },
  { "type": "error", "name": "NotAscending", "inputs": [] },
  {
    "type": "error",
    "name": "NotInCatalog",
    "inputs": [{ "name": "index", "type": "uint256", "internalType": "uint256" }]
  },
  { "type": "error", "name": "SalesUnbounded", "inputs": [] },
  { "type": "error", "name": "TooManyEntries", "inputs": [] },
  {
    "type": "error",
    "name": "UnsupportedVersion",
    "inputs": [{ "name": "version", "type": "uint8", "internalType": "uint8" }]
  }
] as const

/**
 * `BpsFee` (`bluechip.bps-fee.v0`): its address on Base and the devnet.
 *
 * @stability unstable
 * @category contracts
 * @since 0.0.0
 */
export const bpsFee: Address = "0x4904AeAd59A7f8A856e1C25946D388a2a0842aB8"

/**
 * `BpsFee`'s ABI.
 *
 * @stability unstable
 * @category abis
 * @since 0.0.0
 */
export const bpsFeeAbi = [{
  "type": "function",
  "name": "maxFee",
  "inputs": [{
    "name": "outcome",
    "type": "tuple",
    "internalType": "struct Outcome",
    "components": [
      { "name": "cashBefore", "type": "uint256", "internalType": "uint256" },
      { "name": "cashAfter", "type": "uint256", "internalType": "uint256" },
      { "name": "cashDecimals", "type": "uint256", "internalType": "uint256" },
      { "name": "cashPrice", "type": "uint256", "internalType": "uint256" },
      {
        "name": "holdings",
        "type": "tuple[]",
        "internalType": "struct Holding[]",
        "components": [
          { "name": "index", "type": "uint256", "internalType": "uint256" },
          { "name": "token", "type": "address", "internalType": "address" },
          { "name": "decimals", "type": "uint256", "internalType": "uint256" },
          { "name": "before", "type": "uint256", "internalType": "uint256" },
          { "name": "afterward", "type": "uint256", "internalType": "uint256" },
          { "name": "price", "type": "uint256", "internalType": "uint256" },
          { "name": "flags", "type": "uint8", "internalType": "uint8" }
        ]
      },
      { "name": "priced", "type": "bool", "internalType": "bool" },
      { "name": "totalBefore", "type": "uint256", "internalType": "uint256" },
      { "name": "totalAfter", "type": "uint256", "internalType": "uint256" },
      { "name": "lost", "type": "uint256", "internalType": "uint256" },
      { "name": "traded", "type": "uint256", "internalType": "uint256" },
      { "name": "paused", "type": "bool", "internalType": "bool" },
      { "name": "time", "type": "uint256", "internalType": "uint256" }
    ]
  }, { "name": "settings", "type": "bytes", "internalType": "bytes" }],
  "outputs": [{ "name": "", "type": "uint256", "internalType": "uint256" }],
  "stateMutability": "pure"
}, {
  "type": "function",
  "name": "recipient",
  "inputs": [{ "name": "settings", "type": "bytes", "internalType": "bytes" }],
  "outputs": [{ "name": "to", "type": "address", "internalType": "address" }],
  "stateMutability": "pure"
}, {
  "type": "function",
  "name": "supportsInterface",
  "inputs": [{ "name": "interfaceId", "type": "bytes4", "internalType": "bytes4" }],
  "outputs": [{ "name": "", "type": "bool", "internalType": "bool" }],
  "stateMutability": "pure"
}, { "type": "error", "name": "InvalidSettings", "inputs": [] }] as const

/**
 * `Catalogs` (`bluechip.catalogs.v0`): its address on Base and the devnet.
 *
 * @stability unstable
 * @category contracts
 * @since 0.0.0
 */
export const catalogs: Address = "0x90DD16960FFA37C05b13821939086E2268f8a44a"

/**
 * `Catalogs`'s ABI.
 *
 * @stability unstable
 * @category abis
 * @since 0.0.0
 */
export const catalogsAbi = [
  {
    "type": "function",
    "name": "addressOf",
    "inputs": [{ "name": "initData", "type": "bytes", "internalType": "bytes" }],
    "outputs": [{ "name": "catalog", "type": "address", "internalType": "address" }],
    "stateMutability": "view"
  },
  {
    "type": "function",
    "name": "isCatalog",
    "inputs": [{ "name": "catalog", "type": "address", "internalType": "address" }],
    "outputs": [{ "name": "", "type": "bool", "internalType": "bool" }],
    "stateMutability": "view"
  },
  {
    "type": "function",
    "name": "publish",
    "inputs": [{ "name": "initData", "type": "bytes", "internalType": "bytes" }],
    "outputs": [{ "name": "catalog", "type": "address", "internalType": "address" }],
    "stateMutability": "nonpayable"
  },
  {
    "type": "event",
    "name": "CatalogPublished",
    "inputs": [{ "name": "catalog", "type": "address", "indexed": true, "internalType": "address" }],
    "anonymous": false
  },
  {
    "type": "error",
    "name": "InvalidAsset",
    "inputs": [{ "name": "token", "type": "address", "internalType": "address" }]
  },
  {
    "type": "error",
    "name": "InvalidDecimals",
    "inputs": [{ "name": "token", "type": "address", "internalType": "address" }]
  },
  {
    "type": "error",
    "name": "InvalidFee",
    "inputs": [{ "name": "schedule", "type": "address", "internalType": "address" }]
  },
  {
    "type": "error",
    "name": "InvalidFlags",
    "inputs": [{ "name": "token", "type": "address", "internalType": "address" }]
  },
  {
    "type": "error",
    "name": "InvalidPlugin",
    "inputs": [{ "name": "plugin", "type": "address", "internalType": "address" }]
  },
  {
    "type": "error",
    "name": "InvalidPrice",
    "inputs": [{ "name": "token", "type": "address", "internalType": "address" }]
  },
  {
    "type": "error",
    "name": "InvalidVenue",
    "inputs": [{ "name": "target", "type": "address", "internalType": "address" }]
  },
  { "type": "error", "name": "TooManyEntries", "inputs": [] },
  {
    "type": "error",
    "name": "UnsupportedVersion",
    "inputs": [{ "name": "version", "type": "uint8", "internalType": "uint8" }]
  }
] as const

/**
 * `KyberVenue` (`bluechip.kyber-venue.v0`): its address on Base and the devnet.
 *
 * @stability unstable
 * @category contracts
 * @since 0.0.0
 */
export const kyberVenue: Address = "0x480d9e05BCAB56E1DEC7248168703D720432CC5A"

/**
 * `KyberVenue`'s ABI.
 *
 * @stability unstable
 * @category abis
 * @since 0.0.0
 */
export const kyberVenueAbi = [{
  "type": "function",
  "name": "allowances",
  "inputs": [
    { "name": "", "type": "address", "internalType": "address" },
    {
      "name": "",
      "type": "tuple[]",
      "internalType": "struct IVenue.Call[]",
      "components": [{ "name": "target", "type": "address", "internalType": "address" }, {
        "name": "data",
        "type": "bytes",
        "internalType": "bytes"
      }]
    },
    { "name": "", "type": "address", "internalType": "address" },
    { "name": "", "type": "bytes", "internalType": "bytes" }
  ],
  "outputs": [{
    "name": "",
    "type": "tuple[]",
    "internalType": "struct IVenue.Allowance[]",
    "components": [{ "name": "target", "type": "address", "internalType": "address" }, {
      "name": "query",
      "type": "bytes",
      "internalType": "bytes"
    }]
  }],
  "stateMutability": "pure"
}, {
  "type": "function",
  "name": "opaque",
  "inputs": [],
  "outputs": [{ "name": "", "type": "bool", "internalType": "bool" }],
  "stateMutability": "pure"
}, {
  "type": "function",
  "name": "read",
  "inputs": [
    { "name": "target", "type": "address", "internalType": "address" },
    {
      "name": "setup",
      "type": "tuple[]",
      "internalType": "struct IVenue.Call[]",
      "components": [{ "name": "target", "type": "address", "internalType": "address" }, {
        "name": "data",
        "type": "bytes",
        "internalType": "bytes"
      }]
    },
    { "name": "data", "type": "bytes", "internalType": "bytes" },
    { "name": "account", "type": "address", "internalType": "address" },
    { "name": "", "type": "bytes", "internalType": "bytes" }
  ],
  "outputs": [{ "name": "ok", "type": "bool", "internalType": "bool" }, {
    "name": "leg",
    "type": "tuple",
    "internalType": "struct IVenue.Leg",
    "components": [{ "name": "tokenIn", "type": "address", "internalType": "address" }, {
      "name": "tokenOut",
      "type": "address",
      "internalType": "address"
    }, { "name": "amountIn", "type": "uint256", "internalType": "uint256" }]
  }],
  "stateMutability": "pure"
}, {
  "type": "function",
  "name": "supportsInterface",
  "inputs": [{ "name": "interfaceId", "type": "bytes4", "internalType": "bytes4" }],
  "outputs": [{ "name": "", "type": "bool", "internalType": "bool" }],
  "stateMutability": "pure"
}, {
  "type": "function",
  "name": "validateSettings",
  "inputs": [{ "name": "", "type": "address", "internalType": "address" }, {
    "name": "settings",
    "type": "bytes",
    "internalType": "bytes"
  }],
  "outputs": [],
  "stateMutability": "pure"
}, { "type": "error", "name": "InvalidSettings", "inputs": [] }] as const

/**
 * `Pricing` (`bluechip.pricing.v0`): its address on Base and the devnet.
 *
 * @stability unstable
 * @category contracts
 * @since 0.0.0
 */
export const pricing: Address = "0x07e82831f8d6bC9252589991d7790963469F4AF9"

/**
 * `Pricing`'s ABI.
 *
 * @stability unstable
 * @category abis
 * @since 0.0.0
 */
export const pricingAbi = [{
  "type": "function",
  "name": "quote",
  "inputs": [{ "name": "catalog", "type": "address", "internalType": "address" }, {
    "name": "entries",
    "type": "uint256[]",
    "internalType": "uint256[]"
  }, { "name": "time", "type": "uint256", "internalType": "uint256" }],
  "outputs": [{
    "name": "cash",
    "type": "tuple",
    "internalType": "struct IPricing.Quote",
    "components": [{ "name": "price", "type": "uint256", "internalType": "uint256" }, {
      "name": "updatedAt",
      "type": "uint256",
      "internalType": "uint256"
    }, { "name": "open", "type": "bool", "internalType": "bool" }]
  }, {
    "name": "quotes",
    "type": "tuple[]",
    "internalType": "struct IPricing.Quote[]",
    "components": [{ "name": "price", "type": "uint256", "internalType": "uint256" }, {
      "name": "updatedAt",
      "type": "uint256",
      "internalType": "uint256"
    }, { "name": "open", "type": "bool", "internalType": "bool" }]
  }],
  "stateMutability": "view"
}, {
  "type": "error",
  "name": "PriceUnavailable",
  "inputs": [{ "name": "token", "type": "address", "internalType": "address" }]
}, {
  "type": "error",
  "name": "ReadFailed",
  "inputs": [{ "name": "target", "type": "address", "internalType": "address" }]
}, { "type": "error", "name": "SequencerDown", "inputs": [] }] as const

/**
 * `RecoveryDelayPolicy` (`bluechip.recovery-delay-policy.v0`): its address on Base and the devnet.
 *
 * @stability unstable
 * @category contracts
 * @since 0.0.0
 */
export const recoveryDelayPolicy: Address = "0x0B32C87EAE4a29D110d932B6091E9b2Bb6Da461c"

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
 * `SlipstreamVenue` (`bluechip.slipstream-venue.v0`): its address on Base and the devnet.
 *
 * @stability unstable
 * @category contracts
 * @since 0.0.0
 */
export const slipstreamVenue: Address = "0xb7be6374f57badE25a4827413d3Fe2732e52d5BC"

/**
 * `SlipstreamVenue`'s ABI.
 *
 * @stability unstable
 * @category abis
 * @since 0.0.0
 */
export const slipstreamVenueAbi = [{
  "type": "function",
  "name": "MAX_POOLS",
  "inputs": [],
  "outputs": [{ "name": "", "type": "uint256", "internalType": "uint256" }],
  "stateMutability": "view"
}, {
  "type": "function",
  "name": "PATH",
  "inputs": [],
  "outputs": [{ "name": "", "type": "uint8", "internalType": "uint8" }],
  "stateMutability": "view"
}, {
  "type": "function",
  "name": "SINGLE",
  "inputs": [],
  "outputs": [{ "name": "", "type": "uint8", "internalType": "uint8" }],
  "stateMutability": "view"
}, {
  "type": "function",
  "name": "allowances",
  "inputs": [
    { "name": "", "type": "address", "internalType": "address" },
    {
      "name": "",
      "type": "tuple[]",
      "internalType": "struct IVenue.Call[]",
      "components": [{ "name": "target", "type": "address", "internalType": "address" }, {
        "name": "data",
        "type": "bytes",
        "internalType": "bytes"
      }]
    },
    { "name": "", "type": "address", "internalType": "address" },
    { "name": "", "type": "bytes", "internalType": "bytes" }
  ],
  "outputs": [{
    "name": "",
    "type": "tuple[]",
    "internalType": "struct IVenue.Allowance[]",
    "components": [{ "name": "target", "type": "address", "internalType": "address" }, {
      "name": "query",
      "type": "bytes",
      "internalType": "bytes"
    }]
  }],
  "stateMutability": "pure"
}, {
  "type": "function",
  "name": "opaque",
  "inputs": [],
  "outputs": [{ "name": "", "type": "bool", "internalType": "bool" }],
  "stateMutability": "pure"
}, {
  "type": "function",
  "name": "poolKey",
  "inputs": [{ "name": "tokenA", "type": "address", "internalType": "address" }, {
    "name": "tokenB",
    "type": "address",
    "internalType": "address"
  }, { "name": "tickSpacing", "type": "int24", "internalType": "int24" }],
  "outputs": [{ "name": "", "type": "bytes16", "internalType": "bytes16" }],
  "stateMutability": "pure"
}, {
  "type": "function",
  "name": "read",
  "inputs": [
    { "name": "target", "type": "address", "internalType": "address" },
    {
      "name": "setup",
      "type": "tuple[]",
      "internalType": "struct IVenue.Call[]",
      "components": [{ "name": "target", "type": "address", "internalType": "address" }, {
        "name": "data",
        "type": "bytes",
        "internalType": "bytes"
      }]
    },
    { "name": "data", "type": "bytes", "internalType": "bytes" },
    { "name": "account", "type": "address", "internalType": "address" },
    { "name": "settings", "type": "bytes", "internalType": "bytes" }
  ],
  "outputs": [{ "name": "ok", "type": "bool", "internalType": "bool" }, {
    "name": "leg",
    "type": "tuple",
    "internalType": "struct IVenue.Leg",
    "components": [{ "name": "tokenIn", "type": "address", "internalType": "address" }, {
      "name": "tokenOut",
      "type": "address",
      "internalType": "address"
    }, { "name": "amountIn", "type": "uint256", "internalType": "uint256" }]
  }],
  "stateMutability": "pure"
}, {
  "type": "function",
  "name": "supportsInterface",
  "inputs": [{ "name": "interfaceId", "type": "bytes4", "internalType": "bytes4" }],
  "outputs": [{ "name": "", "type": "bool", "internalType": "bool" }],
  "stateMutability": "pure"
}, {
  "type": "function",
  "name": "validateSettings",
  "inputs": [{ "name": "", "type": "address", "internalType": "address" }, {
    "name": "settings",
    "type": "bytes",
    "internalType": "bytes"
  }],
  "outputs": [],
  "stateMutability": "pure"
}, { "type": "error", "name": "InvalidSettings", "inputs": [] }] as const

/**
 * `StandardRules` (`bluechip.standard-rules.v0`): its address on Base and the devnet.
 *
 * @stability unstable
 * @category contracts
 * @since 0.0.0
 */
export const standardRules: Address = "0x76821CF6b2D5885C71F357E0282b559b7eD8CE93"

/**
 * `StandardRules`'s ABI.
 *
 * @stability unstable
 * @category abis
 * @since 0.0.0
 */
export const standardRulesAbi = [
  {
    "type": "function",
    "name": "CASH_RESERVE",
    "inputs": [],
    "outputs": [{ "name": "", "type": "uint8", "internalType": "uint8" }],
    "stateMutability": "view"
  },
  {
    "type": "function",
    "name": "FAIR_PRICE",
    "inputs": [],
    "outputs": [{ "name": "", "type": "uint8", "internalType": "uint8" }],
    "stateMutability": "view"
  },
  {
    "type": "function",
    "name": "REBALANCE",
    "inputs": [],
    "outputs": [{ "name": "", "type": "uint8", "internalType": "uint8" }],
    "stateMutability": "view"
  },
  {
    "type": "function",
    "name": "SLIPPAGE_BUDGET",
    "inputs": [],
    "outputs": [{ "name": "", "type": "uint8", "internalType": "uint8" }],
    "stateMutability": "view"
  },
  {
    "type": "function",
    "name": "STOCK_CAP",
    "inputs": [],
    "outputs": [{ "name": "", "type": "uint8", "internalType": "uint8" }],
    "stateMutability": "view"
  },
  {
    "type": "function",
    "name": "STOP_LOSS_FLOOR",
    "inputs": [],
    "outputs": [{ "name": "", "type": "uint8", "internalType": "uint8" }],
    "stateMutability": "view"
  },
  {
    "type": "function",
    "name": "TRADE_SIZE",
    "inputs": [],
    "outputs": [{ "name": "", "type": "uint8", "internalType": "uint8" }],
    "stateMutability": "view"
  },
  {
    "type": "function",
    "name": "UNIT_LIMITS",
    "inputs": [],
    "outputs": [{ "name": "", "type": "uint8", "internalType": "uint8" }],
    "stateMutability": "view"
  },
  {
    "type": "function",
    "name": "carry",
    "inputs": [
      { "name": "key", "type": "bytes32", "internalType": "bytes32" },
      { "name": "account", "type": "address", "internalType": "address" },
      { "name": "rules", "type": "bytes", "internalType": "bytes" },
      { "name": "from", "type": "address", "internalType": "address" },
      { "name": "fromGuard", "type": "address", "internalType": "address" },
      { "name": "fromKey", "type": "bytes32", "internalType": "bytes32" },
      { "name": "tokens", "type": "address[]", "internalType": "address[]" }
    ],
    "outputs": [],
    "stateMutability": "nonpayable"
  },
  {
    "type": "function",
    "name": "check",
    "inputs": [
      { "name": "key", "type": "bytes32", "internalType": "bytes32" },
      { "name": "account", "type": "address", "internalType": "address" },
      { "name": "rules", "type": "bytes", "internalType": "bytes" },
      {
        "name": "outcome",
        "type": "tuple",
        "internalType": "struct Outcome",
        "components": [
          { "name": "cashBefore", "type": "uint256", "internalType": "uint256" },
          { "name": "cashAfter", "type": "uint256", "internalType": "uint256" },
          { "name": "cashDecimals", "type": "uint256", "internalType": "uint256" },
          { "name": "cashPrice", "type": "uint256", "internalType": "uint256" },
          {
            "name": "holdings",
            "type": "tuple[]",
            "internalType": "struct Holding[]",
            "components": [
              { "name": "index", "type": "uint256", "internalType": "uint256" },
              { "name": "token", "type": "address", "internalType": "address" },
              { "name": "decimals", "type": "uint256", "internalType": "uint256" },
              { "name": "before", "type": "uint256", "internalType": "uint256" },
              { "name": "afterward", "type": "uint256", "internalType": "uint256" },
              { "name": "price", "type": "uint256", "internalType": "uint256" },
              { "name": "flags", "type": "uint8", "internalType": "uint8" }
            ]
          },
          { "name": "priced", "type": "bool", "internalType": "bool" },
          { "name": "totalBefore", "type": "uint256", "internalType": "uint256" },
          { "name": "totalAfter", "type": "uint256", "internalType": "uint256" },
          { "name": "lost", "type": "uint256", "internalType": "uint256" },
          { "name": "traded", "type": "uint256", "internalType": "uint256" },
          { "name": "paused", "type": "bool", "internalType": "bool" },
          { "name": "time", "type": "uint256", "internalType": "uint256" }
        ]
      }
    ],
    "outputs": [],
    "stateMutability": "nonpayable"
  },
  {
    "type": "function",
    "name": "slippageLedger",
    "inputs": [{ "name": "guard", "type": "address", "internalType": "address" }, {
      "name": "key",
      "type": "bytes32",
      "internalType": "bytes32"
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
    "type": "function",
    "name": "unitsMoved",
    "inputs": [
      { "name": "guard", "type": "address", "internalType": "address" },
      { "name": "key", "type": "bytes32", "internalType": "bytes32" },
      { "name": "token", "type": "address", "internalType": "address" },
      { "name": "account", "type": "address", "internalType": "address" },
      { "name": "day", "type": "uint256", "internalType": "uint256" }
    ],
    "outputs": [{ "name": "", "type": "uint256", "internalType": "uint256" }],
    "stateMutability": "view"
  },
  {
    "type": "function",
    "name": "validate",
    "inputs": [{ "name": "rules", "type": "bytes", "internalType": "bytes" }, {
      "name": "assets",
      "type": "tuple[]",
      "internalType": "struct IRuleSet.AssetInfo[]",
      "components": [{ "name": "priced", "type": "bool", "internalType": "bool" }, {
        "name": "tradable",
        "type": "bool",
        "internalType": "bool"
      }, { "name": "flags", "type": "uint8", "internalType": "uint8" }]
    }, { "name": "", "type": "uint8", "internalType": "uint8" }],
    "outputs": [{ "name": "needs", "type": "uint256", "internalType": "uint256" }, {
      "name": "bounds",
      "type": "uint256",
      "internalType": "uint256"
    }],
    "stateMutability": "pure"
  },
  {
    "type": "error",
    "name": "AboveFloor",
    "inputs": [{ "name": "token", "type": "address", "internalType": "address" }]
  },
  { "type": "error", "name": "InvalidRule", "inputs": [{ "name": "kind", "type": "uint8", "internalType": "uint8" }] },
  { "type": "error", "name": "LosesValue", "inputs": [] },
  { "type": "error", "name": "NoProgress", "inputs": [] },
  { "type": "error", "name": "NotNeeded", "inputs": [] },
  {
    "type": "error",
    "name": "OverDailyUnits",
    "inputs": [{ "name": "token", "type": "address", "internalType": "address" }]
  },
  {
    "type": "error",
    "name": "OverOperationUnits",
    "inputs": [{ "name": "token", "type": "address", "internalType": "address" }]
  },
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
    "name": "TooSmall",
    "inputs": [{ "name": "token", "type": "address", "internalType": "address" }]
  },
  { "type": "error", "name": "UnderCashReserve", "inputs": [] },
  { "type": "error", "name": "UnfairPrice", "inputs": [] },
  { "type": "error", "name": "WrongWay", "inputs": [{ "name": "asset", "type": "address", "internalType": "address" }] }
] as const

/**
 * `TradeGuard` (`bluechip.trade-guard.v0`): its address on Base and the devnet.
 *
 * @stability unstable
 * @category contracts
 * @since 0.0.0
 */
export const tradeGuard: Address = "0x51438Fac3DE15641F92178464bb18FDC08854B42"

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
    "inputs": [{ "name": "configs", "type": "address", "internalType": "contract IAgentConfigs" }, {
      "name": "pricing",
      "type": "address",
      "internalType": "contract IPricing"
    }, { "name": "sessionHook", "type": "address", "internalType": "address" }],
    "stateMutability": "nonpayable"
  },
  {
    "type": "function",
    "name": "CONFIGS",
    "inputs": [],
    "outputs": [{ "name": "", "type": "address", "internalType": "contract IAgentConfigs" }],
    "stateMutability": "view"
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
    "name": "MAX_EXECUTION_POLICIES",
    "inputs": [],
    "outputs": [{ "name": "", "type": "uint256", "internalType": "uint256" }],
    "stateMutability": "view"
  },
  {
    "type": "function",
    "name": "MAX_FEE_BPS",
    "inputs": [],
    "outputs": [{ "name": "", "type": "uint256", "internalType": "uint256" }],
    "stateMutability": "view"
  },
  {
    "type": "function",
    "name": "MAX_SETUP",
    "inputs": [],
    "outputs": [{ "name": "", "type": "uint256", "internalType": "uint256" }],
    "stateMutability": "view"
  },
  {
    "type": "function",
    "name": "PRICING",
    "inputs": [],
    "outputs": [{ "name": "", "type": "address", "internalType": "contract IPricing" }],
    "stateMutability": "view"
  },
  {
    "type": "function",
    "name": "SESSION_HOOK",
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
      "name": "configId",
      "type": "bytes32",
      "internalType": "bytes32"
    }, { "name": "initData", "type": "bytes", "internalType": "bytes" }],
    "outputs": [],
    "stateMutability": "nonpayable"
  },
  {
    "type": "function",
    "name": "postCheck",
    "inputs": [{ "name": "", "type": "bytes32", "internalType": "bytes32" }, {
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
    "stateMutability": "view"
  },
  {
    "type": "function",
    "name": "spent",
    "inputs": [
      { "name": "agent", "type": "bytes32", "internalType": "bytes32" },
      { "name": "hook", "type": "address", "internalType": "address" },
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
    "name": "AllowanceLeft",
    "inputs": [{ "name": "target", "type": "address", "internalType": "address" }, {
      "name": "query",
      "type": "bytes",
      "internalType": "bytes"
    }]
  },
  { "type": "error", "name": "CashWithoutAsset", "inputs": [] },
  { "type": "error", "name": "NoCashSide", "inputs": [] },
  {
    "type": "error",
    "name": "NotTheAgentsRuleSet",
    "inputs": [{ "name": "ruleSet", "type": "address", "internalType": "address" }]
  },
  {
    "type": "error",
    "name": "NotTradable",
    "inputs": [{ "name": "token", "type": "address", "internalType": "address" }]
  },
  { "type": "error", "name": "OverDailyCash", "inputs": [] },
  { "type": "error", "name": "OverFee", "inputs": [] },
  { "type": "error", "name": "OverMaxCash", "inputs": [] },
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
    "name": "UnknownHook",
    "inputs": [{ "name": "hook", "type": "address", "internalType": "address" }]
  },
  {
    "type": "error",
    "name": "UnpricedMove",
    "inputs": [{ "name": "token", "type": "address", "internalType": "address" }]
  },
  {
    "type": "error",
    "name": "UnreadableLeg",
    "inputs": [{ "name": "call", "type": "uint256", "internalType": "uint256" }]
  },
  {
    "type": "error",
    "name": "UnsupportedCallType",
    "inputs": [{ "name": "callType", "type": "bytes1", "internalType": "bytes1" }]
  },
  {
    "type": "error",
    "name": "WrongDirection",
    "inputs": [{ "name": "token", "type": "address", "internalType": "address" }]
  }
] as const

/**
 * `ZeroExVenue` (`bluechip.zerox-venue.v0`): its address on Base and the devnet.
 *
 * @stability unstable
 * @category contracts
 * @since 0.0.0
 */
export const zeroExVenue: Address = "0xf0b604A1F70005A52b7a9DDfb46A3426B675F5c7"

/**
 * `ZeroExVenue`'s ABI.
 *
 * @stability unstable
 * @category abis
 * @since 0.0.0
 */
export const zeroExVenueAbi = [{
  "type": "function",
  "name": "allowances",
  "inputs": [
    { "name": "", "type": "address", "internalType": "address" },
    {
      "name": "",
      "type": "tuple[]",
      "internalType": "struct IVenue.Call[]",
      "components": [{ "name": "target", "type": "address", "internalType": "address" }, {
        "name": "data",
        "type": "bytes",
        "internalType": "bytes"
      }]
    },
    { "name": "", "type": "address", "internalType": "address" },
    { "name": "", "type": "bytes", "internalType": "bytes" }
  ],
  "outputs": [{
    "name": "",
    "type": "tuple[]",
    "internalType": "struct IVenue.Allowance[]",
    "components": [{ "name": "target", "type": "address", "internalType": "address" }, {
      "name": "query",
      "type": "bytes",
      "internalType": "bytes"
    }]
  }],
  "stateMutability": "pure"
}, {
  "type": "function",
  "name": "opaque",
  "inputs": [],
  "outputs": [{ "name": "", "type": "bool", "internalType": "bool" }],
  "stateMutability": "pure"
}, {
  "type": "function",
  "name": "read",
  "inputs": [
    { "name": "target", "type": "address", "internalType": "address" },
    {
      "name": "setup",
      "type": "tuple[]",
      "internalType": "struct IVenue.Call[]",
      "components": [{ "name": "target", "type": "address", "internalType": "address" }, {
        "name": "data",
        "type": "bytes",
        "internalType": "bytes"
      }]
    },
    { "name": "data", "type": "bytes", "internalType": "bytes" },
    { "name": "account", "type": "address", "internalType": "address" },
    { "name": "settings", "type": "bytes", "internalType": "bytes" }
  ],
  "outputs": [{ "name": "ok", "type": "bool", "internalType": "bool" }, {
    "name": "leg",
    "type": "tuple",
    "internalType": "struct IVenue.Leg",
    "components": [{ "name": "tokenIn", "type": "address", "internalType": "address" }, {
      "name": "tokenOut",
      "type": "address",
      "internalType": "address"
    }, { "name": "amountIn", "type": "uint256", "internalType": "uint256" }]
  }],
  "stateMutability": "pure"
}, {
  "type": "function",
  "name": "supportsInterface",
  "inputs": [{ "name": "interfaceId", "type": "bytes4", "internalType": "bytes4" }],
  "outputs": [{ "name": "", "type": "bool", "internalType": "bool" }],
  "stateMutability": "pure"
}, {
  "type": "function",
  "name": "validateSettings",
  "inputs": [{ "name": "", "type": "address", "internalType": "address" }, {
    "name": "settings",
    "type": "bytes",
    "internalType": "bytes"
  }],
  "outputs": [],
  "stateMutability": "pure"
}, { "type": "error", "name": "InvalidSettings", "inputs": [] }] as const
