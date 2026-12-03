// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {Test} from "forge-std/Test.sol";

import {Swap} from "../../../../src/venues/calls/CallArgs.sol";
import {Agents} from "../../../utils/Agents.sol";
import {Base} from "../../../utils/Base.sol";
import {CallsHarness} from "../../../utils/CallsHarness.sol";
import {TradeCalls} from "../../../utils/TradeCalls.sol";
import {IKyberRouter} from "../../../utils/Venues.sol";

/// @notice Reading KyberSwap's `swap` at its outer layer: two routes Kyber's API built, then every field changed.
contract KyberCallsTest is Test {
    /// @dev The account the fixture routes pay.
    address internal constant RECIPIENT = 0x000000000000000000000000000000000000dEaD;

    CallsHarness internal calls;
    address internal account = makeAddr("account");

    function setUp() public {
        calls = new CallsHarness();
        calls.configure(Agents.momentumPools());
    }

    // Kyber's API's own routes.

    function test_aBuiltRouteBuyingAaplReadsAsItsLeg() public view {
        (bool ok, Swap memory leg) = calls.kyber(fixture("kyber-buy-aapl.json"), RECIPIENT);

        assertTrue(ok);
        assertEq(abi.encode(leg), abi.encode(Swap(Base.USDC, 100e6, Base.AAPL)));
    }

    function test_aBuiltRouteSellingAaplReadsAsItsLeg() public view {
        (bool ok, Swap memory leg) = calls.kyber(fixture("kyber-sell-aapl.json"), RECIPIENT);

        assertTrue(ok);
        assertEq(abi.encode(leg), abi.encode(Swap(Base.AAPL, 1e8, Base.USDC)));
    }

    function test_aBuiltRoutePayingAnotherAccountFails() public view {
        (bool ok,) = calls.kyber(fixture("kyber-buy-aapl.json"), account);

        assertFalse(ok);
    }

    function test_aBuiltRouteCutShortFails() public view {
        bytes memory data = fixture("kyber-buy-aapl.json");
        assembly ("memory-safe") {
            mstore(data, 400)
        }

        (bool ok,) = calls.kyber(data, RECIPIENT);

        assertFalse(ok);
    }

    // Each field of the description.

    function test_aReceiverOfZeroPaysTheCallerAndPasses() public view {
        (bool ok,) = calls.kyber(swapData(description(address(0))), account);

        assertTrue(ok);
    }

    function test_noMinimumReturnFails() public view {
        IKyberRouter.SwapDescriptionV2 memory desc = description(account);
        desc.minReturnAmount = 0;

        assertRefused(desc);
    }

    function test_noAmountFails() public view {
        IKyberRouter.SwapDescriptionV2 memory desc = description(account);
        desc.amount = 0;

        assertRefused(desc);
    }

    function test_theSameTokenOnBothSidesFails() public view {
        IKyberRouter.SwapDescriptionV2 memory desc = description(account);
        desc.dstToken = Base.USDC;

        assertRefused(desc);
    }

    function test_aFeeReceiverFails() public {
        IKyberRouter.SwapDescriptionV2 memory desc = description(account);
        desc.feeReceivers = new address[](1);
        desc.feeReceivers[0] = makeAddr("fee");

        assertRefused(desc);
    }

    function test_aFeeAmountFails() public view {
        IKyberRouter.SwapDescriptionV2 memory desc = description(account);
        desc.feeAmounts = new uint256[](1);
        desc.feeAmounts[0] = 1;

        assertRefused(desc);
    }

    function test_aPermitFails() public view {
        IKyberRouter.SwapDescriptionV2 memory desc = description(account);
        desc.permit = hex"01";

        assertRefused(desc);
    }

    function test_everyForbiddenFlagFails() public view {
        uint256[8] memory flags = [uint256(0x01), 0x02, 0x04, 0x08, 0x10, 0x40, 0x80, 0x100];
        for (uint256 i; i < flags.length; ++i) {
            IKyberRouter.SwapDescriptionV2 memory desc = description(account);
            desc.flags = flags[i];
            (bool ok,) = calls.kyber(swapData(desc), account);
            assertFalse(ok, vm.toString(flags[i]));
        }
    }

    function test_simpleModeAndFlagsTheRouterIgnoresPass() public view {
        IKyberRouter.SwapDescriptionV2 memory desc = description(account);
        desc.flags = 0x20 | 0x200 | 0x400;

        (bool ok,) = calls.kyber(swapData(desc), account);

        assertTrue(ok);
    }

    // Calldata no encoder makes.

    function test_aTokenWordWithDirtyUpperBitsFails() public view {
        bytes memory data = swapData(description(account));
        uint256 srcToken = descStart(data);
        assembly ("memory-safe") {
            let position := add(add(data, 0x20), srcToken)
            mstore(position, or(mload(position), shl(160, 1)))
        }

        (bool ok,) = calls.kyber(data, account);

        assertFalse(ok);
    }

    function test_aDescriptionOffsetPastTheDataFails() public view {
        bytes memory data = swapData(description(account));
        assembly ("memory-safe") {
            // The execution tuple's fourth head word: the description's offset.
            mstore(add(add(data, 0x20), add(36, 96)), 0xffffff)
        }

        (bool ok,) = calls.kyber(data, account);

        assertFalse(ok);
    }

    function description(address receiver) internal pure returns (IKyberRouter.SwapDescriptionV2 memory) {
        return TradeCalls.kyberDescription(Base.USDC, Base.AAPL, receiver, 500e6, 1);
    }

    function swapData(IKyberRouter.SwapDescriptionV2 memory desc) internal pure returns (bytes memory) {
        return TradeCalls.kyberSwap(Base.KYBER_ROUTER, desc).data;
    }

    function assertRefused(IKyberRouter.SwapDescriptionV2 memory desc) internal view {
        (bool ok,) = calls.kyber(swapData(desc), account);
        assertFalse(ok);
    }

    /// @dev Where the description starts: after the selector, the execution tuple (at 4 + 32), whose fourth head word
    /// holds the description's offset from the tuple's start.
    function descStart(bytes memory data) internal pure returns (uint256 start) {
        assembly ("memory-safe") {
            start := add(36, mload(add(add(data, 0x20), add(36, 96))))
        }
    }

    function fixture(string memory name) internal view returns (bytes memory) {
        string memory json = vm.readFile(string.concat("test/fixtures/calldata/", name));
        return vm.parseJsonBytes(json, ".data");
    }
}
