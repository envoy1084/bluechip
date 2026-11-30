// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {GuardConfig} from "../../src/lib/GuardConfig.sol";
import {FairPrice} from "../../src/rules/FairPrice.sol";
import {TradeGuardTest} from "../utils/TradeGuardTest.sol";

/// @notice Properties of the guard over random trades and holdings, each stated without the guard's code: a buy at
/// Chainlink's price within the trade sizes passes, one paying more than the collar never does, and an agent with
/// trade rules only gets the same answer whichever scope values it.
contract TradeGuardFuzzTest is TradeGuardTest {
    function testFuzz_aBuyAtChainlinksPriceWithinTheTradeSizesPasses(uint256 cost, int256 price) public {
        cost = bound(cost, 5e6, 999e6);
        price = bound(price, 1e8, 10_000e8);
        configure(SESSION, tradeRules());
        feeds[0].set(price, NOW - 60, NOW - 60);

        bytes memory context = begin();
        // Rounded up to the next share unit, so the shares are worth at least what was paid (and, at most, $1 over
        // it: hence trades up to $999).
        buy(0, cost, (cost * 1e10 + uint256(price) - 1) / uint256(price));

        finish(context);
    }

    function testFuzz_aBuyPayingMoreThanTheCollarNeverPasses(uint256 shares, uint256 overpaidBps) public {
        shares = bound(shares, 0.06e8, 8e8);
        overpaidBps = bound(overpaidBps, 102, 2000);
        configure(SESSION, tradeRules());
        // At $100 a share, `shares` are worth as many USDC units; the cost pays `overpaidBps` more, past the 1% collar
        // of the cost.
        uint256 cost = shares * (10_000 + overpaidBps) / 10_000;

        bytes memory context = begin();
        buy(0, cost, shares);

        vm.expectRevert(FairPrice.UnfairPrice.selector);
        finish(context);
    }

    function testFuzz_bothScopesAgreeForAnAgentWithTradeRulesOnly(
        uint256 cost,
        uint256 overpaidBps,
        uint256 otherShares,
        uint256 valuedShares
    ) public {
        cost = bound(cost, 1e6, 1200e6);
        overpaidBps = bound(overpaidBps, 0, 300);
        stocks[1].mint(account, bound(otherShares, 0, 1000e8));
        stocks[3].mint(account, bound(valuedShares, 0, 1000e8));
        usdc.mint(account, cost);
        // $100 a share; the shares are worth `overpaidBps` less than the cost.
        uint256 shares = cost * 1e8 / 100e6 * 10_000 / (10_000 + overpaidBps);

        GuardConfig.Init memory traded = tradeRules();
        GuardConfig.Init memory valued = tradeRules();
        valued.scope = GuardConfig.PORTFOLIO;
        valued.agent = keccak256("the same agent, valued whole");
        configure(SESSION, traded);
        configure(keccak256("portfolio session"), valued);

        uint256 snapshot = vm.snapshotState();
        (bytes memory tradedAnswer, uint256 tradedLedger) = attempt(SESSION, traded.agent, cost, shares);
        vm.revertToState(snapshot);
        (bytes memory valuedAnswer, uint256 valuedLedger) =
            attempt(keccak256("portfolio session"), valued.agent, cost, shares);

        assertEq(valuedAnswer, tradedAnswer, "the same refusal, or none");
        assertEq(valuedLedger, tradedLedger, "the same loss charged");
    }

    /// @dev The buy under session `id`: its revert data (empty when it passed) and the agent's ledger after it.
    function attempt(bytes32 id, bytes32 agent, uint256 cost, uint256 shares)
        internal
        returns (bytes memory answer, uint256 ledger)
    {
        bytes memory context = begin(id, approval(address(usdc)));
        buy(0, cost, shares);
        vm.prank(multiplexer);
        try guard.postCheck(id, account, context) {}
        catch (bytes memory reason) {
            answer = reason;
        }
        (ledger,) = guard.slippageLedger(agent, multiplexer, account);
    }
}
