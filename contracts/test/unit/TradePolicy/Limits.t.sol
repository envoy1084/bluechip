// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {UserOpCalls} from "namera/policies/lib/UserOpCalls.sol";

import {Base} from "../../utils/Base.sol";
import {TradeCalls} from "../../utils/TradeCalls.sol";
import {TradePolicyTest} from "../../utils/TradePolicyTest.sol";

/// @notice The most USDC an operation may put into one stock (Momentum: $500), summed over every pair buying it.
contract TradePolicyLimitsTest is TradePolicyTest {
    function test_aBuyOfExactlyTheMostPasses() public {
        assertEq(check(buyNvda(500e6), NOW), VALID_TODAY);
    }

    function test_aBuyOfOneUnitOverTheMostFails() public {
        assertEq(check(buyNvda(500e6 + 1), NOW), FAILED);
    }

    function test_aSplitBuyOfOneStockOverTheMostFails() public {
        UserOpCalls.Call[] memory first = buyNvda(300e6);

        assertEq(
            check(TradeCalls.pairs(first[0], first[1], kyberNvda(200e6 + 1)[0], kyberNvda(200e6 + 1)[1]), NOW), FAILED
        );
    }

    function test_twoStocksEachAtTheMostPass() public {
        UserOpCalls.Call[] memory nvda = buyNvda(500e6);
        UserOpCalls.Call[] memory aapl = TradeCalls.pair(
            TradeCalls.approve(Base.USDC, Base.KYBER_ROUTER, 500e6),
            TradeCalls.kyberSwap(
                Base.KYBER_ROUTER, TradeCalls.kyberDescription(Base.USDC, Base.AAPL, account, 500e6, 1)
            )
        );

        assertEq(check(TradeCalls.pairs(nvda[0], nvda[1], aapl[0], aapl[1]), NOW), VALID_TODAY);
        assertEq(spentToday(), 1000e6);
    }

    function test_salesDontCountTowardTheMost() public {
        UserOpCalls.Call[] memory buy = buyNvda(500e6);
        UserOpCalls.Call[] memory sell = sellNvda(10e8);

        assertEq(check(TradeCalls.pairs(sell[0], sell[1], buy[0], buy[1]), NOW), VALID_TODAY);
    }

    function kyberNvda(uint256 usdc) internal view returns (UserOpCalls.Call[] memory) {
        return TradeCalls.pair(
            TradeCalls.approve(Base.USDC, Base.KYBER_ROUTER, usdc),
            TradeCalls.kyberSwap(Base.KYBER_ROUTER, TradeCalls.kyberDescription(Base.USDC, Base.NVDA, account, usdc, 1))
        );
    }
}
