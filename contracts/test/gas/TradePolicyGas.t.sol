// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {UserOpCalls} from "namera/policies/lib/UserOpCalls.sol";

import {Base} from "../utils/Base.sol";
import {TradeCalls} from "../utils/TradeCalls.sol";
import {TradePolicyTest} from "../utils/TradePolicyTest.sol";

/// @notice `TradePolicy`'s validation gas per shape for the Momentum agent, from cold storage as in an operation (each
/// test is its own transaction: `isolate`). `forge snapshot` records them in `snapshots/TradePolicyGasTest.json`.
contract TradePolicyGasTest is TradePolicyTest {
    function test_aSinglePoolBuy() public {
        measure("singlePoolBuy", buyNvda(400e6));
    }

    function test_aBuyThroughCbBtc() public {
        measure(
            "pathBuy",
            TradeCalls.pair(
                TradeCalls.approve(Base.USDC, Base.METADEX_ROUTER, 450e6),
                TradeCalls.exactInput(
                    Base.METADEX_ROUTER,
                    TradeCalls.path(Base.USDC, Base.USDC_CBBTC_SPACING, Base.CBBTC, Base.CBBTC_MSTR_SPACING, Base.MSTR),
                    account,
                    450e6,
                    1
                )
            )
        );
    }

    function test_aKyberBuy() public {
        measure(
            "kyberBuy",
            TradeCalls.pair(
                TradeCalls.approve(Base.USDC, Base.KYBER_ROUTER, 500e6),
                TradeCalls.kyberSwap(
                    Base.KYBER_ROUTER, TradeCalls.kyberDescription(Base.USDC, Base.AAPL, account, 500e6, 1)
                )
            )
        );
    }

    function test_aZeroExSell() public {
        measure(
            "zeroExSell",
            TradeCalls.pair(
                TradeCalls.approve(Base.TSLA, Base.ALLOWANCE_HOLDER, 0.752e8),
                TradeCalls.zeroExExec(
                    Base.ALLOWANCE_HOLDER, Base.SETTLER, Base.TSLA, 0.752e8, account, Base.USDC, 297e6
                )
            )
        );
    }

    function test_aSplitBuy() public {
        UserOpCalls.Call[] memory single = buyNvda(300e6);
        measure(
            "splitBuy",
            TradeCalls.pairs(
                single[0],
                single[1],
                TradeCalls.approve(Base.USDC, Base.KYBER_ROUTER, 180e6),
                TradeCalls.kyberSwap(
                    Base.KYBER_ROUTER, TradeCalls.kyberDescription(Base.USDC, Base.NVDA, account, 180e6, 1)
                )
            )
        );
    }

    function test_aSwitchOfThreeHops() public {
        measure(
            "switchThreeHops",
            TradeCalls.pair(
                TradeCalls.approve(Base.AAPL, Base.METADEX_ROUTER, 1e8),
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
                    1e8,
                    1
                )
            )
        );
    }

    function measure(string memory name, UserOpCalls.Call[] memory calls) internal {
        bytes memory callData = TradeCalls.execute(calls, NOW);
        vm.startSnapshotGas(name);
        uint256 validation = check(SESSION, callData);
        vm.stopSnapshotGas();
        assertTrue(validation != FAILED, "measured on a passing operation");
    }
}
