// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {UserOpCalls} from "namera/policies/lib/UserOpCalls.sol";

import {TradeConfig} from "../../../src/lib/TradeConfig.sol";
import {Agents} from "../../utils/Agents.sol";
import {Base} from "../../utils/Base.sol";
import {TradeCalls} from "../../utils/TradeCalls.sol";
import {TradePolicyTest} from "../../utils/TradePolicyTest.sol";
import {IKyberRouter} from "../../utils/Venues.sol";

/// @notice What an operation may look like: approve-and-swap pairs, through a listed venue, each shape the venue allows.
/// The first six are `research/v1/03-trade-policy.md`'s worked examples for the Momentum agent.
contract TradePolicyPairsTest is TradePolicyTest {
    function test_aSinglePoolBuyPassesForItsStatedDay() public {
        assertEq(check(buyNvda(400e6), NOW), VALID_TODAY, "valid only within today");
        assertEq(spentToday(), 400e6, "today's buys");
    }

    function test_aBuyThroughCbBtcPasses() public {
        UserOpCalls.Call[] memory calls = TradeCalls.pair(
            TradeCalls.approve(Base.USDC, Base.METADEX_ROUTER, 450e6),
            TradeCalls.exactInput(
                Base.METADEX_ROUTER,
                TradeCalls.path(Base.USDC, Base.USDC_CBBTC_SPACING, Base.CBBTC, Base.CBBTC_MSTR_SPACING, Base.MSTR),
                account,
                450e6,
                1
            )
        );

        assertEq(check(calls, NOW), VALID_TODAY);
        assertEq(spentToday(), 450e6);
    }

    function test_aKyberBuyPasses() public {
        UserOpCalls.Call[] memory calls = TradeCalls.pair(
            TradeCalls.approve(Base.USDC, Base.KYBER_ROUTER, 500e6),
            TradeCalls.kyberSwap(
                Base.KYBER_ROUTER, TradeCalls.kyberDescription(Base.USDC, Base.AAPL, account, 500e6, 1.39e8)
            )
        );

        assertEq(check(calls, NOW), VALID_TODAY);
        assertEq(spentToday(), 500e6);
    }

    function test_aZeroExSellPassesWithoutCharge() public {
        UserOpCalls.Call[] memory calls = TradeCalls.pair(
            TradeCalls.approve(Base.TSLA, Base.ALLOWANCE_HOLDER, 0.752e8),
            TradeCalls.zeroExExec(Base.ALLOWANCE_HOLDER, Base.SETTLER, Base.TSLA, 0.752e8, account, Base.USDC, 297e6)
        );

        assertEq(check(calls, NOW), VALID, "a sell needs no day's bounds");
        assertEq(spentToday(), 0, "a sell isn't charged");
    }

    function test_aBuySplitAcrossVenuesIsChargedOnce() public {
        UserOpCalls.Call[] memory single = buyNvda(300e6);
        UserOpCalls.Call[] memory calls = TradeCalls.pairs(
            single[0],
            single[1],
            TradeCalls.approve(Base.USDC, Base.KYBER_ROUTER, 180e6),
            TradeCalls.kyberSwap(
                Base.KYBER_ROUTER, TradeCalls.kyberDescription(Base.USDC, Base.NVDA, account, 180e6, 1)
            )
        );

        assertEq(check(calls, NOW), VALID_TODAY);
        assertEq(spentToday(), 480e6);
    }

    function test_switchesThroughUsdcAndCbBtcPassWithoutCharge() public {
        UserOpCalls.Call[] memory calls = TradeCalls.pairs(
            TradeCalls.approve(Base.AAPL, Base.METADEX_ROUTER, 6.98e8),
            TradeCalls.exactInput(
                Base.METADEX_ROUTER,
                TradeCalls.path(Base.AAPL, Base.STOCK_USDC_SPACING, Base.USDC, Base.STOCK_USDC_SPACING, Base.NVDA),
                account,
                6.98e8,
                1
            ),
            TradeCalls.approve(Base.AAPL, Base.METADEX_ROUTER, 6.98e8),
            TradeCalls.exactInput(
                Base.METADEX_ROUTER,
                TradeCalls.path(
                    Base.AAPL,
                    Base.STOCK_USDC_SPACING,
                    Base.USDC,
                    Base.USDC_CBBTC_SPACING,
                    Base.CBBTC,
                    Base.CBBTC_MSTR_SPACING,
                    Base.MSTR
                ),
                account,
                6.98e8,
                1
            )
        );

        assertEq(check(calls, NOW), VALID);
        assertEq(spentToday(), 0);
    }

    // Pairs and approvals.

    function test_anApprovalForMoreThanTheSwapFails() public {
        UserOpCalls.Call[] memory calls = buyNvda(400e6);
        calls[0] = TradeCalls.approve(Base.USDC, Base.METADEX_ROUTER, 400e6 + 1);

        assertEq(check(calls, NOW), FAILED);
    }

    function test_anApprovalForLessThanTheSwapFails() public {
        UserOpCalls.Call[] memory calls = buyNvda(400e6);
        calls[0] = TradeCalls.approve(Base.USDC, Base.METADEX_ROUTER, 400e6 - 1);

        assertEq(check(calls, NOW), FAILED);
    }

    function test_anApprovalToAnotherSpenderFails() public {
        UserOpCalls.Call[] memory calls = buyNvda(400e6);
        calls[0] = TradeCalls.approve(Base.USDC, Base.KYBER_ROUTER, 400e6);

        assertEq(check(calls, NOW), FAILED);
    }

    function test_anApprovalOfAnotherTokenFails() public {
        UserOpCalls.Call[] memory calls = buyNvda(400e6);
        calls[0] = TradeCalls.approve(Base.WETH, Base.METADEX_ROUTER, 400e6);

        assertEq(check(calls, NOW), FAILED);
    }

    function test_anotherFunctionInPlaceOfTheApprovalFails() public {
        UserOpCalls.Call[] memory calls = buyNvda(400e6);
        calls[0].data = abi.encodeWithSignature("transfer(address,uint256)", Base.METADEX_ROUTER, 400e6);

        assertEq(check(calls, NOW), FAILED);
    }

    function test_aSwapWithoutItsApprovalFails() public {
        UserOpCalls.Call[] memory calls = new UserOpCalls.Call[](1);
        calls[0] = buyNvda(400e6)[1];

        assertEq(check(calls, NOW), FAILED);
    }

    function test_noCallsFail() public {
        assertEq(check(new UserOpCalls.Call[](0), NOW), FAILED);
    }

    function test_moreThanTheMostPairsFails() public {
        UserOpCalls.Call[] memory sell = sellNvda(0.1e8);
        UserOpCalls.Call[] memory calls = new UserOpCalls.Call[](10);
        for (uint256 i; i < calls.length; i += 2) {
            calls[i] = sell[0];
            calls[i + 1] = sell[1];
        }

        assertEq(check(calls, NOW), FAILED, "5 pairs, the agent allows 4");
    }

    function test_aSwapSendingEthFails() public {
        UserOpCalls.Call[] memory calls = buyNvda(400e6);
        calls[1].value = 1;

        assertEq(check(calls, NOW), FAILED);
    }

    function test_anApprovalSendingEthFails() public {
        UserOpCalls.Call[] memory calls = buyNvda(400e6);
        calls[0].value = 1;

        assertEq(check(calls, NOW), FAILED);
    }

    // Venues.

    function test_aSwapThroughAnUnlistedContractFails() public {
        address otherRouter = makeAddr("another router");
        UserOpCalls.Call[] memory calls = TradeCalls.pair(
            TradeCalls.approve(Base.USDC, otherRouter, 400e6),
            TradeCalls.exactInputSingle(otherRouter, Base.USDC, Base.NVDA, Base.STOCK_USDC_SPACING, account, 400e6, 1)
        );

        assertEq(check(calls, NOW), FAILED);
    }

    function test_anotherFunctionOfAListedRouterFails() public {
        IKyberRouter.SwapDescriptionV2 memory desc =
            TradeCalls.kyberDescription(Base.USDC, Base.AAPL, account, 500e6, 1);
        UserOpCalls.Call[] memory calls = TradeCalls.pair(
            TradeCalls.approve(Base.USDC, Base.KYBER_ROUTER, 500e6),
            UserOpCalls.Call(
                Base.KYBER_ROUTER, 0, abi.encodeCall(IKyberRouter.swapSimpleMode, (account, desc, hex"c0ffee", ""))
            )
        );

        assertEq(check(calls, NOW), FAILED, "only swap");
    }

    function test_aPathThroughAVenueAllowingOnlySinglePoolsFails() public {
        configure(SESSION, Agents.slipstreamOnly(Agents.momentum(), TradeConfig.SINGLE));
        UserOpCalls.Call[] memory calls = TradeCalls.pair(
            TradeCalls.approve(Base.USDC, Base.METADEX_ROUTER, 400e6),
            TradeCalls.exactInput(
                Base.METADEX_ROUTER, TradeCalls.path(Base.USDC, Base.STOCK_USDC_SPACING, Base.NVDA), account, 400e6, 1
            )
        );

        assertEq(check(calls, NOW), FAILED);
    }

    function test_aSinglePoolSwapThroughAVenueAllowingOnlyPathsFails() public {
        configure(SESSION, Agents.slipstreamOnly(Agents.momentum(), TradeConfig.PATH));

        assertEq(check(buyNvda(400e6), NOW), FAILED);
    }

    function test_aCallToTheAccountItselfFails() public {
        // Not `execute`: Namera reads it as one call to the account.
        bytes memory callData = abi.encodeWithSignature("installModule(uint256,address,bytes)", 1, address(1), "");

        assertEq(check(SESSION, callData), FAILED);
    }
}
