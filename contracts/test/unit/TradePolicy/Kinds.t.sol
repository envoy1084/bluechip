// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {UserOpCalls} from "namera/policies/lib/UserOpCalls.sol";

import {TradeConfig} from "../../../src/lib/TradeConfig.sol";
import {Agents} from "../../utils/Agents.sol";
import {Base} from "../../utils/Base.sol";
import {TradeCalls} from "../../utils/TradeCalls.sol";
import {TradePolicyTest} from "../../utils/TradePolicyTest.sol";

/// @notice What a pair may trade: a buy (USDC to a listed stock), a sell (a listed stock to USDC) or a switch (one
/// listed stock to another), each only in a direction the agent's mode allows.
contract TradePolicyKindsTest is TradePolicyTest {
    function test_aBuyOnlyAgentsSellFails() public {
        configure(SESSION, Agents.withMode(Agents.momentum(), TradeConfig.BUY));

        assertEq(check(sellNvda(1e8), NOW), FAILED);
    }

    function test_aBuyOnlyAgentsSwitchFails() public {
        configure(SESSION, Agents.withMode(Agents.momentum(), TradeConfig.BUY));

        assertEq(check(switchAaplToNvda(), NOW), FAILED);
    }

    function test_aSellOnlyAgentsBuyFails() public {
        configure(SESSION, Agents.withMode(Agents.momentum(), TradeConfig.SELL));

        assertEq(check(buyNvda(400e6), NOW), FAILED);
    }

    function test_aSellOnlyAgentsSellPasses() public {
        configure(SESSION, Agents.withMode(Agents.momentum(), TradeConfig.SELL));

        assertEq(check(sellNvda(1e8), NOW), VALID);
    }

    function test_aSellOnlyAgentsSwitchFails() public {
        configure(SESSION, Agents.withMode(Agents.momentum(), TradeConfig.SELL));

        assertEq(check(switchAaplToNvda(), NOW), FAILED);
    }

    function test_aRebalancersSwitchPasses() public {
        configure(SESSION, Agents.withMode(Agents.momentum(), TradeConfig.REBALANCE));

        assertEq(check(switchAaplToNvda(), NOW), VALID);
    }

    function test_aBuyOfAStockTheAgentDoesntTradeFails() public {
        assertEq(check(kyber(Base.USDC, Base.GOOGL, 100e6), NOW), FAILED, "GOOGL isn't one of its stocks");
    }

    function test_aSaleOfAStockTheAgentDoesntTradeFails() public {
        assertEq(check(kyber(Base.GOOGL, Base.USDC, 1e8), NOW), FAILED);
    }

    function test_aTradeEndingInAnotherTokenFails() public {
        assertEq(check(kyber(Base.USDC, Base.WETH, 100e6), NOW), FAILED, "the account would hold WETH");
    }

    function test_aTradeStartingFromAnotherTokenFails() public {
        assertEq(check(kyber(Base.CBBTC, Base.NVDA, 1e5), NOW), FAILED);
    }

    function switchAaplToNvda() internal view returns (UserOpCalls.Call[] memory) {
        return TradeCalls.pair(
            TradeCalls.approve(Base.AAPL, Base.METADEX_ROUTER, 1e8),
            TradeCalls.exactInput(
                Base.METADEX_ROUTER,
                TradeCalls.path(Base.AAPL, Base.STOCK_USDC_SPACING, Base.USDC, Base.STOCK_USDC_SPACING, Base.NVDA),
                account,
                1e8,
                1
            )
        );
    }

    function kyber(address tokenIn, address tokenOut, uint256 amount)
        internal
        view
        returns (UserOpCalls.Call[] memory)
    {
        return TradeCalls.pair(
            TradeCalls.approve(tokenIn, Base.KYBER_ROUTER, amount),
            TradeCalls.kyberSwap(Base.KYBER_ROUTER, TradeCalls.kyberDescription(tokenIn, tokenOut, account, amount, 1))
        );
    }
}
