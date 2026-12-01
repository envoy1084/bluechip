/**
 * bluechip's deployment on Base Sepolia (paper money). Written by `node scripts/bin.ts contracts record --network
 * sepolia` from `contracts/deployments/84532.json`, or before paper is deployed by `contracts predict --network
 * sepolia` (`predicted`); do not edit.
 *
 * @since 0.0.0
 */

/**
 * Every address paper's deploy placed on Base Sepolia.
 *
 * @stability unstable
 * @category addresses
 * @since 0.0.0
 */
export const sepoliaAddresses = {
  usdc: "0xeB49F8cBabD12A82133F5A98455069C7BF26421B",
  weth: "0xe0CE204dA71E3a98944164cb47c1779d812EF5EB",
  cbBtc: "0xAabf5Dc64CE75Da02EdAED140ab1C99Ed7063Cef",
  sequencerFeed: "0x6657557760862C1AAFf3C9D163B96B78FFdF800e",
  feedWriter: "0x0Ee0F0aFc68d7Cb305b3682594e49C923e616044",
  ethFeed: "0x12a16B9b551fb387C1CCa13Dbeb1024891E9242c",
  cbBtcFeed: "0xe239c3fd747B58e5bC08723be348870FFeA3D103",
  operator: "0x4f4b3b6392cB7FD88F98733d6e8562C2E28554C0",
  predicted: false,
  usdcWethPool: "0xC1E04ae0a03Df28160a3BfaDF9FC07680e82153F",
  usdcCbBtcPool: "0x247a83F496340f3F99fD860a6e235bc6b67da157",
  exchange: {
    factory: "0x1B4E5CD396B1C98593761f76F01f10309d5feC9d",
    router: "0x67272DEba76Bf3D4DD68Fdc385f98BfB3c5feCe1",
    quoter: "0x80Ac150190743a0B2109010945E02705229d3D90",
    aggregator: "0x4DF017A16b9C98868Fd5d55D0513422f29A0bdE7",
    allowanceHolder: "0x18762E4304D14217cBF33141cC2513272ef3F670",
    settler: "0x9A021d7ae6941c24d033d6E3Ddb85E922B2ba814"
  },
  contracts: {
    catalogs: "0x4F5e6f738B4B6d07745ca59bb4fF9Bee2474994c",
    tradeGuard: "0x308bcb62c14e6AFC9612fB42cA896ac5e1bDd0E8",
    standardRules: "0xDD2F5C13f43c6196Cf81c75E296e2d11AF373ddD",
    slipstreamVenue: "0xA7aDb2CFD25218fA242139461049b4ca2558a665",
    kyberVenue: "0xf25067a26e125CaF78f85beF08376DBb9B863711",
    zeroExVenue: "0xA6F71F2D37567031204bBE7F6CCF51035538fb59",
    recoveryDelayPolicy: "0x9Cf73BB9379466B08fA25f727a7cEAc37200e173"
  },
  stocks: [
    {
      symbol: "AAPL",
      token: "0x40eC57217f6d86EDCeA64e3Db5556C1322888ff0",
      feed: "0xCFD82960D0f116cDe26290b1a0A5957114278E59",
      pool: "0xaeF7ddE1dc1754A08886788297C9E2894cf0A29a",
      wethPool: null,
      cbBtcPool: null
    },
    {
      symbol: "AMZN",
      token: "0x5fFf5892a990cBf9b4eb6F02b969514f1Ea20cdA",
      feed: "0x1Ba3CC0931b2d0506e739017Dc8652d6198bCE3d",
      pool: "0x5D3BA35Bd40C4b4970664Bdb3BbA09b87e620ed3",
      wethPool: null,
      cbBtcPool: null
    },
    {
      symbol: "ANT",
      token: "0x646b5058821A3E4a55Cab30E54863320Bd9E9cE3",
      feed: "0xD6d0f77D392df273B15C1493Aa5DA5036b259598",
      pool: "0x5491925f9225FD2e72e9410F6cD3A77B548719C3",
      wethPool: null,
      cbBtcPool: null
    },
    {
      symbol: "CRCL",
      token: "0x464CEdd9A34174Dcd1e7732948Aa3b2dfaf381db",
      feed: "0x4EcE67A782F51B5ccF54bf580c86151cF4eF64Ab",
      pool: "0x1B55bCDCB17379ab1F46bDddBda2d298Ac92e1eA",
      wethPool: null,
      cbBtcPool: null
    },
    {
      symbol: "GOOGL",
      token: "0xAb0Ee4c89a22a7ea5ae51F9BeCfD97729e8aa52a",
      feed: "0x751E85125015E0F3c4A572F6f7FB78810069F5b1",
      pool: "0xf6AAC875a6dC1a5D80272B07B3A6614e215766f9",
      wethPool: "0xC00F27a9B16EcBfF4ea3581f57eace990003F4D6",
      cbBtcPool: null
    },
    {
      symbol: "INTC",
      token: "0xE487D7bF69c6F1EaB75bb5D90C7d1335693FFDD1",
      feed: "0x9107D942CAc147f3609b11424538E66A47682268",
      pool: "0xd0BadC1820f0eD86d66c36305176c31214a8e2Bc",
      wethPool: null,
      cbBtcPool: null
    },
    {
      symbol: "META",
      token: "0x64C13914B78F3BcCea7bAc103c22fEA047dFd7Dc",
      feed: "0xBe9d00c771E5Dc0216De75c543B635817C65E34a",
      pool: "0x9197441F3affF06De6Cb9E7ce6eC0925efa609c9",
      wethPool: null,
      cbBtcPool: null
    },
    {
      symbol: "MSFT",
      token: "0x6f413102CdB438Fd368f34D5cb5ef224293cECdE",
      feed: "0x61B2a05fE698dC9927BDBb31Bdd73E8e519AF218",
      pool: "0x7bea2a3B5bd0F87783E9433769Ef0bB8081429f4",
      wethPool: null,
      cbBtcPool: null
    },
    {
      symbol: "MSTR",
      token: "0x9B39b6ab2CC843a61d78C510f82abb1addD8dD18",
      feed: "0x619fa959cF33D666206Ce756Aa44CF2Caeb08fc9",
      pool: "0x41B7792060a205B4260A69d74c3AA3a2C45cFF2a",
      wethPool: null,
      cbBtcPool: "0x7D087f760AcA1AC48058aE1882B7b577E7b025a8"
    },
    {
      symbol: "NVDA",
      token: "0xcCD90dfFe5541a78598536b9ADa24120A435A45E",
      feed: "0xcfd508Ff55b53A893ed38be86E5826343FdCCd9d",
      pool: "0x763341FED968573Aefb54a28752eCc9968860b15",
      wethPool: "0xd01e68C5e5AEb354FC207560aF1d2bC7484bC65f",
      cbBtcPool: null
    },
    {
      symbol: "SNDK",
      token: "0x634cf2fF74e8029671A8c299AEa1C1dc3B55E208",
      feed: "0x6617Fb6dfb752D55668EA1141eEe1bb42207De73",
      pool: "0x98C1512eD2C75602bc10B3C4946bE039Ee97d8f0",
      wethPool: null,
      cbBtcPool: null
    },
    {
      symbol: "SPCX",
      token: "0x15B130294EfD029cF690F714969F29cD2c032DD8",
      feed: "0x9715FdF63E5ED3FaC6914548beA8Bb0c90A8B39d",
      pool: "0x8E3B954dD8b96bBfeEcFCBAaac3Df1647E995Fd3",
      wethPool: null,
      cbBtcPool: null
    },
    {
      symbol: "TSLA",
      token: "0x3bD6B2eA9815a245D2aE62c5275ae64C83327b83",
      feed: "0x0eD8CFd8aDE39B80b5984b9ed66ea0197Dfc06b3",
      pool: "0xa611BD1a6FbECfDC05c71AE923349838AaFc296b",
      wethPool: null,
      cbBtcPool: null
    }
  ]
} as const
