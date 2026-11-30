// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {UserOpCalls} from "namera/policies/lib/UserOpCalls.sol";

import {Base} from "../utils/Base.sol";
import {TradeCalls} from "../utils/TradeCalls.sol";
import {TradePolicyTest} from "../utils/TradePolicyTest.sol";
import {IKyberRouter} from "../utils/Venues.sol";

/// @notice Properties of the Momentum agent's checks over random inputs. Each states the rule independently of the
/// policy's code: what must pass, what must never pass, and that nothing the agent sends makes the policy revert.
contract TradePolicyFuzzTest is TradePolicyTest {
    uint256 internal constant DAY = 86_400;
    uint256 internal constant MOST_PER_STOCK = 500e6;
    /// @dev The latest time an agent may state: below bit 47 (EntryPoint v0.9 reads it as a block range).
    uint256 internal constant LATEST_TIME = (1 << 47) - 1;

    function testFuzz_aBuyWithinTheLimitsPassesForTheUtcDayItStates(uint256 usdc, uint256 time) public {
        usdc = bound(usdc, 1, MOST_PER_STOCK);
        time = bound(time, 0, LATEST_TIME);

        uint256 validation = check(buyNvda(usdc), time);

        uint256 validAfter = validation >> 208;
        uint256 validUntil = (validation >> 160) & type(uint48).max;
        assertEq(validAfter % DAY, 0, "starts at midnight UTC");
        assertEq(validUntil - validAfter, DAY - 1, "lasts one day");
        assertTrue(validAfter <= time && time <= validUntil, "contains the stated time");
        assertEq(uint160(validation), 0, "no aggregator, no failure");
    }

    function testFuzz_aBuyPayingAnyoneButTheAccountNeverPasses(address recipient) public {
        vm.assume(recipient != account);
        UserOpCalls.Call[] memory calls = buyNvda(100e6);
        calls[1] = TradeCalls.exactInputSingle(
            Base.METADEX_ROUTER, Base.USDC, Base.NVDA, Base.STOCK_USDC_SPACING, recipient, 100e6, 1
        );

        assertEq(check(calls, NOW), FAILED);
    }

    function testFuzz_anApprovalOtherThanTheSwapsInputNeverPasses(uint256 usdc, uint256 approved) public {
        usdc = bound(usdc, 1, MOST_PER_STOCK);
        vm.assume(approved != usdc);
        UserOpCalls.Call[] memory calls = buyNvda(usdc);
        calls[0] = TradeCalls.approve(Base.USDC, Base.METADEX_ROUTER, approved);

        assertEq(check(calls, NOW), FAILED);
    }

    function testFuzz_aBuyOverTheMostPerStockNeverPasses(uint256 usdc) public {
        usdc = bound(usdc, MOST_PER_STOCK + 1, (1 << 104) - 1);

        assertEq(check(buyNvda(usdc), NOW), FAILED);
    }

    function testFuzz_aSplitBuyIsChargedItsSum(uint256 first, uint256 second) public {
        first = bound(first, 1, MOST_PER_STOCK - 1);
        second = bound(second, 1, MOST_PER_STOCK - first);
        UserOpCalls.Call[] memory a = buyNvda(first);
        UserOpCalls.Call[] memory b = buyNvda(second);

        assertEq(check(TradeCalls.pairs(a[0], a[1], b[0], b[1]), NOW), VALID_TODAY);
        assertEq(spentToday(), first + second);
    }

    function testFuzz_anyKyberFlagTheRouterActsOnNeverPasses(uint256 flags) public {
        // Partial fill, extra ETH, claim, burns, fees on the output and in basis points, approve fund.
        vm.assume(flags & 0x1DF != 0);
        UserOpCalls.Call[] memory calls = kyberBuy(flags);

        assertEq(check(calls, NOW), FAILED);
    }

    function testFuzz_anyOtherKyberFlagsPass(uint256 flags) public {
        flags = flags & ~uint256(0x1DF);

        assertEq(check(kyberBuy(flags), NOW), VALID_TODAY);
    }

    function testFuzz_randomSwapCalldataNeverPassesNorReverts(bytes calldata data, uint8 venue) public {
        address[3] memory venues = [Base.METADEX_ROUTER, Base.KYBER_ROUTER, Base.ALLOWANCE_HOLDER];
        address target = venues[venue % 3];
        UserOpCalls.Call[] memory calls =
            TradeCalls.pair(TradeCalls.approve(Base.USDC, target, 100e6), UserOpCalls.Call(target, 0, data));

        assertEq(check(calls, NOW), FAILED);
    }

    function testFuzz_aValidSwapWithAnyWordCorruptedNeverReverts(uint256 position, uint256 value) public {
        UserOpCalls.Call[] memory calls = buyNvda(100e6);
        bytes memory data = calls[1].data;
        position = bound(position, 4, data.length - 32);
        assembly ("memory-safe") {
            mstore(add(add(data, 0x20), position), value)
        }

        // Either answer is fine; reverting is not: a malformed call is refused, never a failure of the check itself.
        uint256 validation = check(calls, NOW);
        assertTrue(validation == FAILED || validation == VALID_TODAY);
    }

    function kyberBuy(uint256 flags) internal view returns (UserOpCalls.Call[] memory) {
        return TradeCalls.pair(
            TradeCalls.approve(Base.USDC, Base.KYBER_ROUTER, 100e6),
            TradeCalls.kyberSwap(Base.KYBER_ROUTER, kyberDescription(flags))
        );
    }

    function kyberDescription(uint256 flags) internal view returns (IKyberRouter.SwapDescriptionV2 memory desc) {
        desc = TradeCalls.kyberDescription(Base.USDC, Base.AAPL, account, 100e6, 1);
        desc.flags = flags;
    }
}
