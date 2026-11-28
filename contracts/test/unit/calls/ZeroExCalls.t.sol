// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {Test} from "forge-std/Test.sol";

import {Leg} from "../../../src/lib/calls/CallArgs.sol";
import {Agents} from "../../utils/Agents.sol";
import {Base} from "../../utils/Base.sol";
import {CallsHarness} from "../../utils/CallsHarness.sol";
import {TradeCalls} from "../../utils/TradeCalls.sol";
import {IAllowanceHolder, ISettler} from "../../utils/Venues.sol";

/// @notice Reading 0x's `AllowanceHolder.exec` wrapping its Settler's `execute`, at the outer layer. Built from the
/// verified ABIs: 0x's API needs a key, so there's no route it built here.
contract ZeroExCallsTest is Test {
    CallsHarness internal calls;
    address internal account = makeAddr("account");

    function setUp() public {
        calls = new CallsHarness();
        calls.configure(Agents.encode(Agents.momentum()), Base.USDC);
    }

    function test_anExecReadsAsItsLeg() public view {
        (bool ok, Leg memory leg) = calls.zeroEx(sell(account, Base.USDC, 297e6), account, Base.SETTLER);

        assertTrue(ok);
        assertEq(abi.encode(leg), abi.encode(Leg(Base.TSLA, 0.752e8, Base.USDC)));
    }

    function test_anotherOperatorFails() public {
        bytes memory settlement = execute(account, Base.USDC, 297e6);
        bytes memory data = abi.encodeCall(
            IAllowanceHolder.exec, (makeAddr("operator"), Base.TSLA, 0.752e8, payable(Base.SETTLER), settlement)
        );

        assertRefused(data);
    }

    function test_anotherTargetFails() public {
        bytes memory settlement = execute(account, Base.USDC, 297e6);
        bytes memory data = abi.encodeCall(
            IAllowanceHolder.exec, (Base.SETTLER, Base.TSLA, 0.752e8, payable(makeAddr("target")), settlement)
        );

        assertRefused(data);
    }

    function test_aSettlementWithAPermitFails() public view {
        bytes memory settlement = abi.encodeCall(
            ISettler.executeWithPermit,
            (ISettler.AllowedSlippage(account, Base.USDC, 297e6), new bytes[](0), bytes32(0), hex"01")
        );

        assertRefused(exec(settlement));
    }

    function test_aSettlementPayingAnotherAccountFails() public {
        assertRefused(sell(makeAddr("someone"), Base.USDC, 297e6));
    }

    function test_aSettlementWithNoMinimumFails() public view {
        assertRefused(sell(account, Base.USDC, 0));
    }

    function test_aSettlementBuyingWhatItSellsFails() public view {
        assertRefused(sell(account, Base.TSLA, 1));
    }

    function test_anExecOfNothingFails() public view {
        bytes memory data =
            TradeCalls.zeroExExec(Base.ALLOWANCE_HOLDER, Base.SETTLER, Base.TSLA, 0, account, Base.USDC, 297e6).data;

        assertRefused(data);
    }

    function test_aSettlementShorterThanItsSlippageTermsFails() public view {
        assertRefused(exec(abi.encodePacked(ISettler.execute.selector, account, Base.USDC)));
    }

    function sell(address recipient, address buyToken, uint256 minOut) internal pure returns (bytes memory) {
        return TradeCalls.zeroExExec(
            Base.ALLOWANCE_HOLDER, Base.SETTLER, Base.TSLA, 0.752e8, recipient, buyToken, minOut
        )
        .data;
    }

    function execute(address recipient, address buyToken, uint256 minOut) internal pure returns (bytes memory) {
        return abi.encodeCall(
            ISettler.execute, (ISettler.AllowedSlippage(recipient, buyToken, minOut), new bytes[](0), bytes32(0))
        );
    }

    function exec(bytes memory settlement) internal pure returns (bytes memory) {
        return
            abi.encodeCall(IAllowanceHolder.exec, (Base.SETTLER, Base.TSLA, 0.752e8, payable(Base.SETTLER), settlement));
    }

    function assertRefused(bytes memory data) internal view {
        (bool ok,) = calls.zeroEx(data, account, Base.SETTLER);
        assertFalse(ok);
    }
}
