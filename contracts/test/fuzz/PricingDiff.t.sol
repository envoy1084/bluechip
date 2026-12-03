// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {AgentConfig} from "../../src/core/libraries/AgentConfig.sol";
import {Catalog} from "../../src/core/libraries/Catalog.sol";
import {Moves} from "../../src/core/libraries/Moves.sol";
import {Prices} from "../../src/core/libraries/Prices.sol";
import {Outcome} from "../../src/interfaces/types/Outcome.sol";
import {GuardTest} from "../utils/GuardTest.sol";
import {MovesHarness} from "../utils/Harnesses.sol";
import {TestOutcomeRecorder} from "../utils/StandIns.sol";

/// @notice The outcome the guard hands its rules, through `Pricing`, against the same outcome made inline as the guard
/// made it before `Pricing` was a module: each measured asset that needs a price read straight from its catalog entry,
/// then `Value`. A buy of stock 1 by a portfolio agent of stocks 1 and 2 and the sourced asset (so its own indices
/// aren't its catalog's), holding random amounts of each at random prices.
contract PricingDiffTest is GuardTest {
    uint256 internal constant ASSETS = 3;

    TestOutcomeRecorder internal recorder;
    MovesHarness internal judge = new MovesHarness();

    function setUp() public override {
        super.setUp();
        recorder = new TestOutcomeRecorder();
    }

    function testFuzz_theRulesSeeTheOutcomeTheInlinePricesMake(
        uint64[ASSETS] memory held,
        uint64[3] memory answers,
        uint32[3] memory ages,
        uint32 cost
    ) public {
        cost = uint32(bound(cost, 5e6, 1000e6));
        for (uint256 i; i < 3; ++i) {
            feeds[i].set(int256(bound(answers[i], 1, 1e14)), NOW, NOW - bound(ages[i], 0, 26 hours));
        }
        stocks[1].mint(account, held[0]);
        stocks[2].mint(account, held[1]);
        sourced.mint(account, held[2]);
        configure(portfolioBuyer());

        uint256 cashBefore = usdc.balanceOf(account);
        uint256[ASSETS] memory before = balances();
        run(buy(address(stocks[1]), cost, 1e8));

        assertEq(recorder.encoded(), abi.encode(inlineOutcome(cashBefore, before)));
    }

    /// @dev Buys only (no rule needed to bound sales), every priced asset measured, the recorder its only rule set.
    function portfolioBuyer() internal view returns (AgentConfig.Init memory init) {
        init = trader();
        init.mode = AgentConfig.BUY;
        init.scope = AgentConfig.PORTFOLIO;
        init.assets = new uint16[](ASSETS);
        (init.assets[0], init.assets[1], init.assets[2]) = (STOCK1, STOCK2, SOURCED);
        init.tradable = 0x1;
        init.ruleSets[0] = AgentConfig.RuleSet(address(recorder), "");
    }

    function balances() internal view returns (uint256[ASSETS] memory list) {
        list[0] = stocks[1].balanceOf(account);
        list[1] = stocks[2].balanceOf(account);
        list[2] = sourced.balanceOf(account);
    }

    function inlineOutcome(uint256 cashBefore, uint256[ASSETS] memory before) internal returns (Outcome memory) {
        AgentConfig.Init memory init = portfolioBuyer();
        Moves.Input memory input;
        input.mode = init.mode;
        input.prices = init.prices;
        input.portfolio = true;
        input.cashBefore = cashBefore;
        input.cashAfter = usdc.balanceOf(account);
        input.cashDecimals = 6;
        input.cashPrice = 1e18;
        (input.cashToken, input.cashUpdatedAt, input.cashOpen) = (address(usdc), NOW, true);
        input.time = NOW;
        input.assets = new Moves.Asset[](ASSETS);
        uint256[ASSETS] memory afterward = balances();
        for (uint256 i; i < ASSETS; ++i) {
            Catalog.Entry memory entry = Catalog.asset(catalog, init.assets[i]);
            Moves.Asset memory asset = Moves.Asset({
                index: i,
                token: entry.token,
                decimals: entry.decimals,
                priced: true,
                tradable: i == 0,
                flags: 0,
                before: before[i],
                afterward: afterward[i],
                price: 0,
                updatedAt: 0,
                open: false
            });
            if (Moves.needsPrice(input, asset)) (asset.price, asset.updatedAt, asset.open) = Prices.read(entry, NOW);
            input.assets[i] = asset;
        }
        return judge.value(input, true);
    }
}
