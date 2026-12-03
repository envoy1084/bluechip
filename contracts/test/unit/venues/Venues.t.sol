// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {Test} from "forge-std/Test.sol";

import {IVenue} from "../../../src/interfaces/IVenue.sol";
import {KyberVenue} from "../../../src/venues/KyberVenue.sol";
import {SlipstreamVenue} from "../../../src/venues/SlipstreamVenue.sol";
import {ZeroExVenue} from "../../../src/venues/ZeroExVenue.sol";
import {SlipstreamCalls} from "../../../src/venues/calls/SlipstreamCalls.sol";
import {Agents} from "../../utils/Agents.sol";
import {Base} from "../../utils/Base.sol";
import {TradeCalls} from "../../utils/TradeCalls.sol";

/// @notice The venue adapters as `TradeGuard` calls them: what settings each accepts, whether it's opaque, and the
/// leg it reads from a setup and a call (the call libraries' own cases are in `test/unit/venues/calls/`). Each takes one exact
/// approval of the input to the call's target, and lists no other allowance.
contract VenuesTest is Test {
    SlipstreamVenue internal slipstream = new SlipstreamVenue();
    KyberVenue internal kyber = new KyberVenue();
    ZeroExVenue internal zeroEx = new ZeroExVenue();
    address internal account = makeAddr("account");

    // Slipstream.

    function test_slipstreamIsNotOpaque() public view {
        assertFalse(slipstream.opaque());
    }

    function test_slipstreamAcceptsShapesAndPools() public view {
        slipstream.validateSettings(Base.METADEX_ROUTER, settings(3));
    }

    function test_slipstreamRefusesSettingsWithoutAPool() public {
        vm.expectRevert(IVenue.InvalidSettings.selector);
        slipstream.validateSettings(Base.METADEX_ROUTER, abi.encodePacked(uint8(3)));
    }

    function test_slipstreamRefusesAPartialPool() public {
        vm.expectRevert(IVenue.InvalidSettings.selector);
        slipstream.validateSettings(Base.METADEX_ROUTER, abi.encodePacked(settings(3), uint8(1)));
    }

    function test_slipstreamRefusesNoShapes() public {
        vm.expectRevert(IVenue.InvalidSettings.selector);
        slipstream.validateSettings(Base.METADEX_ROUTER, settings(0));
    }

    function test_slipstreamRefusesAnUnknownShape() public {
        vm.expectRevert(IVenue.InvalidSettings.selector);
        slipstream.validateSettings(Base.METADEX_ROUTER, settings(4));
    }

    function test_slipstreamRefusesAPoolListedTwice() public {
        bytes memory pools = Agents.momentumPools();
        vm.expectRevert(IVenue.InvalidSettings.selector);
        slipstream.validateSettings(Base.METADEX_ROUTER, abi.encodePacked(uint8(3), pools, _first(pools)));
    }

    function test_slipstreamRefusesAZeroPool() public {
        vm.expectRevert(IVenue.InvalidSettings.selector);
        slipstream.validateSettings(Base.METADEX_ROUTER, abi.encodePacked(uint8(3), bytes16(0)));
    }

    function test_slipstreamRefusesMoreThanItsPools() public {
        bytes memory pools = abi.encodePacked(uint8(3));
        for (uint256 i = 1; i <= 129; ++i) {
            pools = abi.encodePacked(pools, bytes16(uint128(i)));
        }
        vm.expectRevert(IVenue.InvalidSettings.selector);
        slipstream.validateSettings(Base.METADEX_ROUTER, pools);
    }

    function test_slipstreamReadsASinglePoolSwap() public view {
        bytes memory data =
            TradeCalls.exactInputSingle(
            Base.METADEX_ROUTER, Base.USDC, Base.NVDA, Base.STOCK_USDC_SPACING, account, 400e6, 1
        )
        .data;

        (bool ok, IVenue.Leg memory leg) = slipstream.read(
            Base.METADEX_ROUTER, approval(Base.USDC, Base.METADEX_ROUTER, 400e6), data, account, settings(1)
        );

        assertTrue(ok);
        assertEq(abi.encode(leg), abi.encode(expected(Base.USDC, Base.NVDA, 400e6)));
    }

    function test_slipstreamReadsAPath() public view {
        bytes memory route =
            TradeCalls.path(Base.USDC, Base.USDC_CBBTC_SPACING, Base.CBBTC, Base.CBBTC_MSTR_SPACING, Base.MSTR);
        bytes memory data = TradeCalls.exactInput(Base.METADEX_ROUTER, route, account, 400e6, 1).data;

        (bool ok, IVenue.Leg memory leg) = slipstream.read(
            Base.METADEX_ROUTER, approval(Base.USDC, Base.METADEX_ROUTER, 400e6), data, account, settings(2)
        );

        assertTrue(ok);
        assertEq(abi.encode(leg), abi.encode(expected(Base.USDC, Base.MSTR, 400e6)));
    }

    function test_slipstreamRefusesAShapeItsSettingsDontAllow() public view {
        bytes memory data =
            TradeCalls.exactInputSingle(
            Base.METADEX_ROUTER, Base.USDC, Base.NVDA, Base.STOCK_USDC_SPACING, account, 400e6, 1
        )
        .data;

        (bool ok,) = slipstream.read(
            Base.METADEX_ROUTER, approval(Base.USDC, Base.METADEX_ROUTER, 400e6), data, account, settings(2)
        );

        assertFalse(ok);
    }

    function test_slipstreamRefusesAnotherSelector() public view {
        (bool ok,) = slipstream.read(
            Base.METADEX_ROUTER, approval(Base.USDC, Base.METADEX_ROUTER, 400e6), hex"12345678", account, settings(3)
        );
        assertFalse(ok);
    }

    function test_aPoolsKeyIsTheLibrarys() public view {
        assertEq(
            slipstream.poolKey(Base.NVDA, Base.USDC, 10), bytes16(SlipstreamCalls.poolKey(Base.USDC, Base.NVDA, 10))
        );
    }

    // Kyber.

    function test_kyberIsOpaque() public view {
        assertTrue(kyber.opaque());
    }

    function test_kyberTakesNoSettings() public {
        kyber.validateSettings(Base.KYBER_ROUTER, "");
        vm.expectRevert(IVenue.InvalidSettings.selector);
        kyber.validateSettings(Base.KYBER_ROUTER, hex"01");
    }

    function test_kyberReadsASwap() public view {
        bytes memory data =
            TradeCalls.kyberSwap(
            Base.KYBER_ROUTER, TradeCalls.kyberDescription(Base.USDC, Base.AAPL, account, 500e6, 1)
        )
        .data;

        (bool ok, IVenue.Leg memory leg) =
            kyber.read(Base.KYBER_ROUTER, approval(Base.USDC, Base.KYBER_ROUTER, 500e6), data, account, "");

        assertTrue(ok);
        assertEq(abi.encode(leg), abi.encode(expected(Base.USDC, Base.AAPL, 500e6)));
    }

    function test_kyberRefusesAnotherSelector() public view {
        (bool ok,) =
            kyber.read(Base.KYBER_ROUTER, approval(Base.USDC, Base.KYBER_ROUTER, 500e6), hex"12345678", account, "");
        assertFalse(ok);
    }

    // 0x.

    function test_zeroExIsOpaque() public view {
        assertTrue(zeroEx.opaque());
    }

    function test_zeroExTakesItsSettlersAddress() public {
        zeroEx.validateSettings(Base.ALLOWANCE_HOLDER, abi.encodePacked(Base.SETTLER));
        vm.expectRevert(IVenue.InvalidSettings.selector);
        zeroEx.validateSettings(Base.ALLOWANCE_HOLDER, abi.encodePacked(address(0)));
    }

    function test_zeroExReadsAnExec() public view {
        bytes memory data =
            TradeCalls.zeroExExec(Base.ALLOWANCE_HOLDER, Base.SETTLER, Base.AAPL, 2e8, account, Base.USDC, 1).data;

        (bool ok, IVenue.Leg memory leg) = zeroEx.read(
            Base.ALLOWANCE_HOLDER,
            approval(Base.AAPL, Base.ALLOWANCE_HOLDER, 2e8),
            data,
            account,
            abi.encodePacked(Base.SETTLER)
        );

        assertTrue(ok);
        assertEq(abi.encode(leg), abi.encode(expected(Base.AAPL, Base.USDC, 2e8)));
    }

    function test_zeroExRefusesAnotherSettler() public {
        bytes memory data =
            TradeCalls.zeroExExec(Base.ALLOWANCE_HOLDER, Base.SETTLER, Base.AAPL, 2e8, account, Base.USDC, 1).data;

        (bool ok,) = zeroEx.read(
            Base.ALLOWANCE_HOLDER,
            approval(Base.AAPL, Base.ALLOWANCE_HOLDER, 2e8),
            data,
            account,
            abi.encodePacked(makeAddr("another settler"))
        );

        assertFalse(ok);
    }

    // The setup: one exact approval of the input to the target.

    function test_aLegWithoutItsApprovalIsRefused() public view {
        bytes memory data = singleSwap();
        (bool ok,) = slipstream.read(Base.METADEX_ROUTER, new IVenue.Call[](0), data, account, settings(1));
        assertFalse(ok);
    }

    function test_anApprovalOfAnotherAmountIsRefused() public view {
        (bool ok,) = slipstream.read(
            Base.METADEX_ROUTER, approval(Base.USDC, Base.METADEX_ROUTER, 400e6 + 1), singleSwap(), account, settings(1)
        );
        assertFalse(ok);
    }

    function test_anApprovalOfAnotherTokenIsRefused() public view {
        (bool ok,) = slipstream.read(
            Base.METADEX_ROUTER, approval(Base.NVDA, Base.METADEX_ROUTER, 400e6), singleSwap(), account, settings(1)
        );
        assertFalse(ok);
    }

    function test_anApprovalToAnotherSpenderIsRefused() public view {
        (bool ok,) = slipstream.read(
            Base.METADEX_ROUTER, approval(Base.USDC, Base.KYBER_ROUTER, 400e6), singleSwap(), account, settings(1)
        );
        assertFalse(ok);
    }

    function test_anApprovalWithADirtySpenderWordIsRefused() public view {
        IVenue.Call[] memory setup = approval(Base.USDC, Base.METADEX_ROUTER, 400e6);
        setup[0].data = abi.encodeWithSelector(
            bytes4(0x095ea7b3), uint256(uint160(Base.METADEX_ROUTER)) | (1 << 200), uint256(400e6)
        );
        (bool ok,) = slipstream.read(Base.METADEX_ROUTER, setup, singleSwap(), account, settings(1));
        assertFalse(ok);
    }

    function test_aSecondSetupCallIsRefused() public view {
        IVenue.Call[] memory setup = new IVenue.Call[](2);
        setup[0] = approval(Base.USDC, Base.METADEX_ROUTER, 400e6)[0];
        setup[1] = setup[0];
        (bool ok,) = slipstream.read(Base.METADEX_ROUTER, setup, singleSwap(), account, settings(1));
        assertFalse(ok);
    }

    function singleSwap() internal view returns (bytes memory) {
        return TradeCalls.exactInputSingle(
            Base.METADEX_ROUTER, Base.USDC, Base.NVDA, Base.STOCK_USDC_SPACING, account, 400e6, 1
        )
        .data;
    }

    function approval(address token, address spender, uint256 amount)
        internal
        pure
        returns (IVenue.Call[] memory setup)
    {
        setup = new IVenue.Call[](1);
        setup[0] = IVenue.Call(token, abi.encodeWithSelector(bytes4(0x095ea7b3), spender, amount));
    }

    function expected(address tokenIn, address tokenOut, uint256 amountIn) internal pure returns (IVenue.Leg memory) {
        return IVenue.Leg(tokenIn, tokenOut, amountIn);
    }

    function settings(uint8 shapes) internal pure returns (bytes memory) {
        return abi.encodePacked(shapes, Agents.momentumPools());
    }

    function _first(bytes memory pools) private pure returns (bytes16 key) {
        assembly ("memory-safe") {
            key := mload(add(pools, 0x20))
        }
    }
}
