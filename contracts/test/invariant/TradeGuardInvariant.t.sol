// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {PolicyStorage} from "namera/policies/lib/PolicyStorage.sol";

import {TradeGuard} from "../../src/core/TradeGuard.sol";
import {AgentConfig} from "../../src/core/libraries/AgentConfig.sol";
import {LegTest} from "../utils/LegTest.sol";
import {Rules} from "../utils/Rules.sol";
import {SetupCalls} from "../utils/SetupCalls.sol";
import {TestOutcomeRecorder, TestToken} from "../utils/StandIns.sol";
import {GuardHandler} from "./handlers/GuardHandler.sol";

/// @notice Whatever an agent's operations do, at any rate and over any days, through Slipstream or Permit2 with any
/// setup (through the lax adapter, which accepts any, so the guard alone keeps these): the cash it spends in a day
/// stays within its daily budget, what it loses to prices within its slippage budget, no operation leaves an allowance
/// (an ERC-20's or Permit2's), nothing reaches a stranger, the fees paid reach only the treasury, and the rules never
/// see them.
contract TradeGuardInvariantTest is LegTest {
    uint128 internal constant DAILY_CASH = 3000e6;
    uint128 internal constant SLIPPAGE = 50e18;

    GuardHandler internal handler;
    TestOutcomeRecorder internal recorder;
    address internal stranger = makeAddr("stranger");

    function setUp() public override {
        super.setUp();
        SetupCalls.Parts memory parts = SetupCalls.Parts({
            input: address(usdc),
            cost: 0,
            otherAsset: address(stocks[1]),
            foreignToken: address(new TestToken("FOREIGN", 18)),
            permit2: address(permit2),
            router: address(permitRouter),
            stranger: stranger,
            expiry: EXPIRY
        });
        recorder = new TestOutcomeRecorder();
        // The handler runs the checks after the calls, so the guard is built again with it as the hook.
        guard = new TradeGuard(configs, pricing, vm.computeCreateAddress(address(this), vm.getNonce(address(this)) + 1));
        handler = new GuardHandler(guard, router, usdc, [stocks[0], stocks[1]], SESSION, parts, treasury, recorder);
        AgentConfig.Init memory init = agent(LAX);
        init.hook = address(handler);
        // Stocks 0 and 1 only: the handler never trades the vault's unpriced shares.
        init.tradable = 0x3;
        init.dailyCash = DAILY_CASH;
        init.maxCashIn = 2000e6;
        init.ruleSets[0].rules = abi.encodePacked(
            Rules.tradeSize(1e18, 2000e18), Rules.fairPrice(500, 500), Rules.slippageBudget(SLIPPAGE, 7 days)
        );
        AgentConfig.RuleSet[] memory sets = new AgentConfig.RuleSet[](2);
        (sets[0], sets[1]) = (init.ruleSets[0], AgentConfig.RuleSet(address(recorder), ""));
        init.ruleSets = sets;
        handler.configure(abi.encode(init));
        usdc.mint(address(handler), 1_000_000e6);

        targetContract(address(handler));
        bytes4[] memory actions = new bytes4[](4);
        (actions[0], actions[1], actions[2], actions[3]) =
        (handler.buy.selector, handler.sell.selector, handler.leg.selector, handler.wait.selector);
        targetSelector(FuzzSelector(address(handler), actions));
    }

    function invariant_aDaysCashStaysWithinItsBudget() public view {
        assertLe(guard.spent(AGENT, address(handler), address(handler), block.timestamp), DAILY_CASH);
    }

    function invariant_lossesStayWithinTheSlippageBudget() public view {
        (uint256 used,) =
            rules.slippageLedger(address(guard), PolicyStorage.configKey(AGENT, address(handler)), address(handler));
        assertLe(used, SLIPPAGE);
    }

    function invariant_noAllowanceIsLeft() public view {
        address[4] memory spenders = [address(router), address(permit2), address(permitRouter), stranger];
        for (uint256 i; i < spenders.length; ++i) {
            assertEq(usdc.allowance(address(handler), spenders[i]), 0, "USDC");
            assertEq(stocks[0].allowance(address(handler), spenders[i]), 0, "stock 0");
            assertEq(stocks[1].allowance(address(handler), spenders[i]), 0, "stock 1");
        }
        (uint160 toRouter,,) = permit2.allowance(address(handler), address(usdc), address(permitRouter));
        (uint160 toStranger,,) = permit2.allowance(address(handler), address(usdc), stranger);
        assertEq(toRouter + toStranger, 0, "Permit2");
    }

    function invariant_nothingReachesAStranger() public view {
        assertEq(usdc.balanceOf(stranger) + stocks[0].balanceOf(stranger) + stocks[1].balanceOf(stranger), 0);
    }

    function invariant_theFeesPaidReachOnlyTheTreasury() public view {
        assertEq(usdc.balanceOf(treasury), handler.feesPaid());
    }

    function invariant_theRulesNeverSeeTheFee() public view {
        assertEq(handler.feeSeenByRules(), 0);
    }

    function invariant_aStockTheAgentOnlyHoldsNeverMoves() public view {
        assertEq(TestToken(stocks[2]).balanceOf(address(handler)), 0);
    }

    /// @dev The handler's own path: a fair buy is included and one 10% over is refused, so the runs above judge
    /// both outcomes.
    function test_theHandlerIncludesAFairBuyAndRefusesAnUnfairOne() public {
        handler.buy(0, 100e6, 1000, 0);
        handler.buy(0, 100e6, 0, 0);
        assertEq(abi.encode(handler.included(), handler.refused()), abi.encode(uint256(1), uint256(1)));
    }

    /// @dev And a Permit2 leg: the honest setup (the low bit) is included; a setup of one call transferring the input
    /// to a stranger (kind 4) fails validation.
    /// @dev And a fee: within the catalog's 0.5% it is paid, one unit over it is refused.
    function test_theHandlerPaysAFeeWithinTheMaximumAndRefusesOneOver() public {
        handler.buy(0, 100e6, 1000, 0.5e6);
        handler.buy(0, 100e6, 1000, 0.5e6 + 1);
        assertEq(abi.encode(handler.included(), handler.refused(), handler.feesPaid()), abi.encode(1, 1, 0.5e6));
    }

    function test_theHandlerIncludesAnHonestLegAndDropsAnInvalidOne() public {
        handler.leg(1, 100e6);
        handler.leg(2 | (4 << 8), 100e6);
        assertEq(abi.encode(handler.included(), handler.invalid()), abi.encode(uint256(1), uint256(1)));
    }
}
