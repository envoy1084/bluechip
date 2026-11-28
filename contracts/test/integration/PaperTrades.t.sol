// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {ERC4337} from "solady/accounts/ERC4337.sol";

import {UserOpCalls} from "namera/policies/lib/UserOpCalls.sol";

import {PaperListing} from "../../script/config/PaperListing.sol";
import {TradeGuard} from "../../src/TradeGuard.sol";
import {TradePolicy} from "../../src/TradePolicy.sol";
import {GuardConfig} from "../../src/lib/GuardConfig.sol";
import {Outcome} from "../../src/lib/Outcome.sol";
import {TradeConfig} from "../../src/lib/TradeConfig.sol";
import {MintableToken} from "../../src/paper/MintableToken.sol";
import {PaperPaths} from "../../src/paper/PaperPaths.sol";
import {FairPrice} from "../../src/rules/FairPrice.sol";
import {SlippageBudget} from "../../src/rules/SlippageBudget.sol";
import {TradeSize} from "../../src/rules/TradeSize.sol";
import {GuardRunner} from "../utils/GuardRunner.sol";
import {PaperTest} from "../utils/PaperTest.sol";
import {TradeCalls} from "../utils/TradeCalls.sol";
import {ISettler} from "../utils/Venues.sol";

/// @notice Every v1 shape on paper, validated by `TradePolicy` as Smart Sessions would and guarded by `TradeGuard`
/// around the real fill: a MetaDEX buy, a path through cbBTC, a switch through USDC, a Kyber route split across pools
/// and a 0x sale. The agent trades NVDA, MSTR, AAPL and GOOGL; the account holds $100,000 and 2 AAPL.
contract PaperTradesTest is PaperTest {
    bytes32 internal constant SESSION = keccak256("paper session");

    TradePolicy internal policy;
    TradeGuard internal guard;
    GuardRunner internal account = GuardRunner(makeAddr("paper account"));
    address internal multiplexer = makeAddr("smart session");

    function setUp() public override {
        super.setUp();
        deployCodeTo("GuardRunner.sol:GuardRunner", address(account));
        MintableToken(paper.usdc).mint(address(account), 100_000e6);
        MintableToken(stock(AAPL)).mint(address(account), 2e8);

        policy = new TradePolicy(paper.usdc);
        vm.prank(multiplexer);
        policy.initializeWithMultiplexer(address(account), SESSION, abi.encode(tradeConfig()));
        guard = new TradeGuard(paper.usdc, paper.sequencerFeed, 1 hours);
        account.configure(guard, SESSION, abi.encode(guardConfig()));
    }

    function test_aMetaDexBuyPasses() public {
        trade(
            TradeCalls.pair(
                TradeCalls.approve(paper.usdc, paper.router, 1000e6),
                TradeCalls.exactInputSingle(
                    paper.router, paper.usdc, stock(NVDA), PaperListing.STOCK_USDC_SPACING, address(account), 1000e6, 1
                )
            )
        );

        assertEq(balanceOf(stock(NVDA), address(account)), 9.997e8);
    }

    function test_aBuyThroughCbBtcPasses() public {
        bytes memory route = path(
            paper.usdc, PaperListing.USDC_CBBTC_SPACING, paper.cbBtc, PaperListing.STOCK_CBBTC_SPACING, stock(MSTR)
        );
        trade(
            TradeCalls.pair(
                TradeCalls.approve(paper.usdc, paper.router, 1000e6),
                TradeCalls.exactInput(paper.router, route, address(account), 1000e6, 1)
            )
        );

        assertEq(balanceOf(stock(MSTR), address(account)), 333_133_130);
    }

    function test_aSwitchThroughUsdcPasses() public {
        bytes memory route = path(
            stock(AAPL), PaperListing.STOCK_USDC_SPACING, paper.usdc, PaperListing.STOCK_USDC_SPACING, stock(NVDA)
        );
        trade(
            TradeCalls.pair(
                TradeCalls.approve(stock(AAPL), paper.router, 1e8),
                TradeCalls.exactInput(paper.router, route, address(account), 1e8, 1)
            )
        );

        assertEq(balanceOf(stock(NVDA), address(account)), 199_880_018);
    }

    function test_aKyberRouteSplitAcrossPoolsPasses() public {
        PaperPaths.Leg[] memory legs = new PaperPaths.Leg[](2);
        legs[0] = leg(path(paper.usdc, PaperListing.STOCK_USDC_SPACING, stock(NVDA)), 600e6);
        legs[1] = leg(
            path(paper.usdc, PaperListing.USDC_WETH_SPACING, paper.weth, PaperListing.STOCK_WETH_SPACING, stock(NVDA)),
            400e6
        );
        trade(
            TradeCalls.pair(
                TradeCalls.approve(paper.usdc, paper.aggregator, 1000e6),
                TradeCalls.paperKyberSwap(
                    paper.aggregator,
                    TradeCalls.kyberDescription(paper.usdc, stock(NVDA), address(account), 1000e6, 1),
                    legs
                )
            )
        );

        assertEq(balanceOf(stock(NVDA), address(account)), 999_580_035);
    }

    function test_aZeroExSalePasses() public {
        PaperPaths.Leg[] memory legs = new PaperPaths.Leg[](1);
        legs[0] = leg(path(stock(AAPL), PaperListing.STOCK_USDC_SPACING, paper.usdc), 1e8);
        trade(
            TradeCalls.pair(
                TradeCalls.approve(stock(AAPL), paper.allowanceHolder, 1e8),
                TradeCalls.paperZeroExExec(
                    paper.allowanceHolder,
                    paper.settler,
                    stock(AAPL),
                    1e8,
                    ISettler.AllowedSlippage(address(account), paper.usdc, 199e6),
                    legs
                )
            )
        );

        assertEq(balanceOf(paper.usdc, address(account)), 100_000e6 + 199_940_000);
    }

    /// @dev The operation passes `TradePolicy`'s validation, then fills with `TradeGuard` around it.
    function trade(UserOpCalls.Call[] memory calls) internal {
        ERC4337.PackedUserOperation memory op;
        op.sender = address(account);
        op.callData = TradeCalls.execute(calls, NOW);
        vm.prank(multiplexer);
        uint256 validation = policy.checkUserOpPolicy(SESSION, op);
        assertEq(uint160(validation), 0, "validation passes");

        account.run(guard, SESSION, calls);
    }

    function tradeConfig() internal view returns (TradeConfig.Init memory init) {
        init.version = TradeConfig.VERSION;
        init.settings =
            TradeConfig.Settings({mode: TradeConfig.BOTH, maxPairs: 4, maxUsdcIn: 5000e6, dailyBudget: 20_000e6});
        init.agent = keccak256("paper agent");
        init.stocks = tradable();
        init.pools = new TradeConfig.Pool[](8);
        init.pools[0] = TradeConfig.Pool(paper.usdc, stock(NVDA), PaperListing.STOCK_USDC_SPACING);
        init.pools[1] = TradeConfig.Pool(paper.usdc, stock(MSTR), PaperListing.STOCK_USDC_SPACING);
        init.pools[2] = TradeConfig.Pool(paper.usdc, stock(AAPL), PaperListing.STOCK_USDC_SPACING);
        init.pools[3] = TradeConfig.Pool(paper.usdc, stock(GOOGL), PaperListing.STOCK_USDC_SPACING);
        init.pools[4] = TradeConfig.Pool(paper.usdc, paper.cbBtc, PaperListing.USDC_CBBTC_SPACING);
        init.pools[5] = TradeConfig.Pool(paper.cbBtc, stock(MSTR), PaperListing.STOCK_CBBTC_SPACING);
        init.pools[6] = TradeConfig.Pool(paper.usdc, paper.weth, PaperListing.USDC_WETH_SPACING);
        init.pools[7] = TradeConfig.Pool(paper.weth, stock(NVDA), PaperListing.STOCK_WETH_SPACING);
        init.venues = new TradeConfig.Venue[](3);
        init.venues[0] =
            TradeConfig.Venue(TradeConfig.SLIPSTREAM, TradeConfig.SINGLE | TradeConfig.PATH, paper.router, address(0));
        init.venues[1] = TradeConfig.Venue(TradeConfig.KYBER, 0, paper.aggregator, address(0));
        init.venues[2] = TradeConfig.Venue(TradeConfig.ZEROX, 0, paper.allowanceHolder, paper.settler);
    }

    /// @dev Every paper stock, by ascending token, trading the four the agent trades: trade rules, a 3% collar.
    function guardConfig() internal view returns (GuardConfig.Init memory init) {
        init.version = GuardConfig.VERSION;
        init.mode = Outcome.BOTH;
        init.scope = GuardConfig.TRADED;
        init.prices = Outcome.Prices({tradeWhilePaused: false, liveAge: 26 hours, pausedAge: 80 hours});
        init.markets = new GuardConfig.Market[](paper.stocks.length);
        address[] memory trades = tradable();
        for (uint256 i = 0; i < paper.stocks.length; ++i) {
            bool canTrade = false;
            for (uint256 j = 0; j < trades.length; ++j) {
                if (trades[j] == paper.stocks[i].token) canTrade = true;
            }
            init.markets[i] = GuardConfig.Market(paper.stocks[i].token, paper.stocks[i].feed, canTrade);
        }
        for (uint256 i = 1; i < init.markets.length; ++i) {
            for (uint256 j = i; j > 0 && init.markets[j].token < init.markets[j - 1].token; --j) {
                (init.markets[j], init.markets[j - 1]) = (init.markets[j - 1], init.markets[j]);
            }
        }
        init.rules = new GuardConfig.Rule[](3);
        init.rules[0] = GuardConfig.Rule(GuardConfig.TRADE_SIZE, abi.encode(TradeSize.Config(1e6, 1e12)));
        init.rules[1] = GuardConfig.Rule(GuardConfig.FAIR_PRICE, abi.encode(FairPrice.Config(300, 300)));
        init.rules[2] = GuardConfig.Rule(GuardConfig.SLIPPAGE_BUDGET, abi.encode(SlippageBudget.Config(1000e6, 7 days)));
        init.opaqueSpenders = new address[](2);
        init.opaqueSpenders[0] = paper.aggregator;
        init.opaqueSpenders[1] = paper.allowanceHolder;
        init.agent = keccak256("paper agent");
    }

    function tradable() internal view returns (address[] memory stocks) {
        stocks = new address[](4);
        stocks[0] = stock(NVDA);
        stocks[1] = stock(MSTR);
        stocks[2] = stock(AAPL);
        stocks[3] = stock(GOOGL);
    }
}
