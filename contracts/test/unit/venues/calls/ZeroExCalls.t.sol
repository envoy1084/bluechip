// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {Test} from "forge-std/Test.sol";

import {Swap} from "../../../../src/venues/calls/CallArgs.sol";
import {Agents} from "../../../utils/Agents.sol";
import {Base} from "../../../utils/Base.sol";
import {CallsHarness} from "../../../utils/CallsHarness.sol";
import {TradeCalls} from "../../../utils/TradeCalls.sol";
import {IAllowanceHolder, ISettler} from "../../../utils/Venues.sol";

/// @notice Reading 0x's `AllowanceHolder.exec` wrapping its Settler's `execute`, at the outer layer: on routes 0x's API
/// built (`test/fixtures/calldata/zerox-*.json`, paying `RECIPIENT`), and on calldata built from the verified ABIs.
contract ZeroExCallsTest is Test {
    address internal constant RECIPIENT = 0x00000000000000000000000000000000b1C0FfEE;

    CallsHarness internal calls;
    address internal account = makeAddr("account");

    function setUp() public {
        calls = new CallsHarness();
        calls.configure(Agents.momentumPools());
    }

    function test_aBuiltRouteBuyingAaplReadsAsItsLeg() public view {
        (bool ok, Swap memory leg) = calls.zeroEx(fixture("zerox-buy-aapl.json"), RECIPIENT, Base.SETTLER);

        assertTrue(ok);
        assertEq(abi.encode(leg), abi.encode(Swap(Base.USDC, 100e6, Base.AAPL)));
    }

    function test_aBuiltRouteSellingAaplReadsAsItsLeg() public view {
        (bool ok, Swap memory leg) = calls.zeroEx(fixture("zerox-sell-aapl.json"), RECIPIENT, Base.SETTLER);

        assertTrue(ok);
        assertEq(abi.encode(leg), abi.encode(Swap(Base.AAPL, 1e8, Base.USDC)));
    }

    /// @dev A route filled on Aerodrome: its actions pay the taker directly and leave the Settler's slippage terms zero,
    /// so validation can't read who gets the output (MetaDEX's router trades the same pool, readably).
    function test_aBuiltRouteWithoutSlippageTermsFails() public view {
        (bool ok,) = calls.zeroEx(fixture("zerox-buy-aapl-unchecked.json"), RECIPIENT, Base.SETTLER);

        assertFalse(ok);
    }

    function test_aBuiltRoutePayingAnotherAccountFails() public view {
        (bool ok,) = calls.zeroEx(fixture("zerox-buy-aapl.json"), account, Base.SETTLER);

        assertFalse(ok);
    }

    function test_aBuiltRouteThroughASettlerNotConfiguredFails() public {
        (bool ok,) = calls.zeroEx(fixture("zerox-buy-aapl.json"), RECIPIENT, makeAddr("the previous settler"));

        assertFalse(ok);
    }

    function test_aBuiltRouteCutShortFails() public view {
        bytes memory data = fixture("zerox-buy-aapl.json");
        // Into the Settler's slippage terms.
        assembly ("memory-safe") {
            mstore(data, 200)
        }

        (bool ok,) = calls.zeroEx(data, RECIPIENT, Base.SETTLER);

        assertFalse(ok);
    }

    function test_anExecReadsAsItsLeg() public view {
        (bool ok, Swap memory leg) = calls.zeroEx(sell(account, Base.USDC, 297e6), account, Base.SETTLER);

        assertTrue(ok);
        assertEq(abi.encode(leg), abi.encode(Swap(Base.TSLA, 0.752e8, Base.USDC)));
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

    function fixture(string memory name) internal view returns (bytes memory) {
        string memory json = vm.readFile(string.concat("test/fixtures/calldata/", name));
        return vm.parseJsonBytes(json, ".data");
    }
}
