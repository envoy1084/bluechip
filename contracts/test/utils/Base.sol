// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

/// @notice Base mainnet's addresses the tests use: tokens, venues, and the account stack (as in
/// `packages/chain/src/deployments/Base.ts` and `research/v1/02-venues.md`).
library Base {
    uint256 internal constant CHAIN_ID = 8453;

    // Tokens. The stocks are Coinbase's B20 tokens (8 decimals), precompiles on Base.
    address internal constant USDC = 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913;
    address internal constant WETH = 0x4200000000000000000000000000000000000006;
    address internal constant CBBTC = 0xcbB7C0000aB88B473b1f5aFd9ef808440eed33Bf;
    address internal constant NVDA = 0xb20000000000000000000078ee7ce2fE4908108C;
    address internal constant MSTR = 0xb2000000000000000000004884b426556b92883d;
    address internal constant AAPL = 0xb200000000000000000000C2e324d24d7eEcd1fb;
    address internal constant TSLA = 0xb2000000000000000000001e800a7f5189430cD0;
    address internal constant GOOGL = 0xb2000000000000000000002D0BA3164cc74f58B7;

    /// @dev Chainlink's L2 sequencer uptime feed.
    address internal constant SEQUENCER_UPTIME_FEED = 0xBCF85224fc0756B9Fa45aA7892530B47e10b6433;

    // Venues.
    address internal constant METADEX_ROUTER = 0x9Ee35Bf1bd69a03c6F0393582030fCe8Bb93D418;
    address internal constant KYBER_ROUTER = 0x6131B5fae19EA4f9D964eAc0408E4408b66337b5;
    address internal constant ALLOWANCE_HOLDER = 0x0000000000001fF3684f28c67538d4D072C22734;
    address internal constant SETTLER = 0x7130a552999C7e2cae6B38F9336e90c457ABD47d;

    // MetaDEX pools' tick spacings: every stock's USDC pool, the deepest USDC/cbBTC pool and MSTR's cbBTC pool.
    int24 internal constant STOCK_USDC_SPACING = 10;
    int24 internal constant USDC_CBBTC_SPACING = 50;
    int24 internal constant CBBTC_MSTR_SPACING = 10;

    // The account stack.
    address internal constant ENTRY_POINT = 0x0000000071727De22E5E9d8BAf0edAc6f37da032;
    address internal constant KERNEL_FACTORY = 0x2577507b78c2008Ff367261CB6285d44ba5eF2E9;
    address internal constant KERNEL_ECDSA_VALIDATOR = 0x845ADb2C711129d4f3966735eD98a9F09fC4cE57;
    address internal constant SMART_SESSION = 0x26e62071c25F003BA503898e0d716Cd98CEF6e80;
    address internal constant ECDSA_SESSION_VALIDATOR = 0xee0a318cE5B01D2867a90fc216890Ab96cA6490F;
    address internal constant ALLOW_POLICY = 0xD7FFA7B9537E8E566E0BD261A6E55F36e09D51B4;
    address internal constant SESSION_HOOK = 0xC4a0D4dB5F4f51E19F4D164389Dbdd35c9743519;
}
