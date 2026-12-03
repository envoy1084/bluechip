// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {ERC4337} from "solady/accounts/ERC4337.sol";

import {UserOpCalls} from "namera/policies/lib/UserOpCalls.sol";

import {PaperListing} from "../../script/config/PaperListing.sol";
import {PaperExchange} from "../../script/lib/PaperExchange.sol";
import {AgentConfigs} from "../../src/core/AgentConfigs.sol";
import {Catalogs} from "../../src/core/Catalogs.sol";
import {Pricing} from "../../src/core/Pricing.sol";
import {TradeGuard} from "../../src/core/TradeGuard.sol";
import {AgentConfig} from "../../src/core/libraries/AgentConfig.sol";
import {MintableToken} from "../../src/paper/MintableToken.sol";
import {PaperPaths} from "../../src/paper/PaperPaths.sol";
import {StandardRules} from "../../src/rules/StandardRules.sol";
import {KyberVenue} from "../../src/venues/KyberVenue.sol";
import {SlipstreamVenue} from "../../src/venues/SlipstreamVenue.sol";
import {ZeroExVenue} from "../../src/venues/ZeroExVenue.sol";
import {GuardRunner} from "../utils/GuardRunner.sol";
import {PaperTest} from "../utils/PaperTest.sol";
import {Rules} from "../utils/Rules.sol";
import {TradeCalls} from "../utils/TradeCalls.sol";
import {ISettler} from "../utils/Venues.sol";

/// @notice Every v1 shape on paper, through paper's catalog: validated by `TradeGuard` as Smart Sessions would run it,
/// and guarded by it around the real fill: a MetaDEX buy, a path through cbBTC, a switch through USDC, a Kyber route split across pools
/// and a 0x sale. The agent trades NVDA, MSTR, AAPL and GOOGL; the account holds $100,000 and 2 AAPL.
contract PaperTradesTest is PaperTest {
    bytes32 internal constant SESSION = keccak256("paper session");
    /// @dev The id `SessionHook` gives the session's first execution policy.
    bytes32 internal constant EXECUTION = keccak256(abi.encode(SESSION, uint256(0)));

    TradeGuard internal guard;
    StandardRules internal rules;
    address internal catalog;
    GuardRunner internal account = GuardRunner(makeAddr("paper account"));
    address internal multiplexer = makeAddr("smart session");

    function setUp() public override {
        super.setUp();
        deployCodeTo("GuardRunner.sol:GuardRunner", address(account));
        MintableToken(paper.usdc).mint(address(account), 100_000e6);
        MintableToken(stock(AAPL)).mint(address(account), 2e8);

        Catalogs catalogs = new Catalogs();
        guard = new TradeGuard(new AgentConfigs(catalogs), new Pricing(), address(account));
        rules = new StandardRules();
        address[3] memory adapters =
            [address(new SlipstreamVenue()), address(new KyberVenue()), address(new ZeroExVenue())];
        catalog = catalogs.publish(abi.encode(paperCatalog(adapters)));
        vm.prank(multiplexer);
        guard.initializeWithMultiplexer(address(account), SESSION, abi.encode(agentConfig()));
        account.configure(guard, EXECUTION, abi.encode(agentConfig()));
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

    /// @dev The operation passes the guard's validation as Smart Sessions runs it, then fills with the guard around it.
    function trade(UserOpCalls.Call[] memory calls) internal {
        ERC4337.PackedUserOperation memory op;
        op.sender = address(account);
        op.callData = TradeCalls.execute(calls, NOW);
        vm.prank(multiplexer);
        uint256 validation = guard.checkUserOpPolicy(SESSION, op);
        assertEq(uint160(validation), 0, "validation passes");

        account.run(guard, EXECUTION, calls);
    }

    /// @dev NVDA, MSTR, AAPL and GOOGL, every venue, both ways, in the traded scope: trade rules, a 3% collar and a
    /// $1,000 weekly slippage budget (the opaque venues need it).
    function agentConfig() internal view returns (AgentConfig.Init memory init) {
        init.version = AgentConfig.VERSION;
        init.catalog = catalog;
        init.hook = address(account);
        init.agent = keccak256("paper agent");
        init.mode = AgentConfig.BOTH;
        init.scope = AgentConfig.TRADED;
        init.prices = AgentConfig.Prices({tradeWhilePaused: false, liveAge: 26 hours, pausedAge: 80 hours});
        init.maxLegs = 4;
        init.assets = new uint16[](4);
        // Catalog indices, ascending: paper lists its stocks in `PaperListing` order.
        (init.assets[0], init.assets[1], init.assets[2], init.assets[3]) =
        (uint8(AAPL), uint8(GOOGL), uint8(MSTR), uint8(NVDA));
        init.tradable = 0xf;
        init.venues = new uint8[](3);
        (init.venues[0], init.venues[1], init.venues[2]) = (0, 1, 2);
        init.maxCashIn = 5000e6;
        init.dailyCash = 20_000e6;
        init.ruleSets = new AgentConfig.RuleSet[](1);
        init.ruleSets[0] = AgentConfig.RuleSet(
            address(rules),
            abi.encodePacked(
                Rules.tradeSize(1e18, 1e24), Rules.fairPrice(300, 300), Rules.slippageBudget(1000e18, 7 days)
            )
        );
    }
}
