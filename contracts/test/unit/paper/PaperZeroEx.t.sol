// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {PaperListing} from "../../../script/config/PaperListing.sol";
import {MintableToken} from "../../../src/paper/MintableToken.sol";
import {PaperAllowanceHolder} from "../../../src/paper/PaperAllowanceHolder.sol";
import {PaperPaths} from "../../../src/paper/PaperPaths.sol";
import {PaperSettler} from "../../../src/paper/PaperSettler.sol";
import {Swap} from "../../../src/venues/calls/CallArgs.sol";
import {CallsHarness} from "../../utils/CallsHarness.sol";
import {PaperTest} from "../../utils/PaperTest.sol";
import {TradeCalls} from "../../utils/TradeCalls.sol";
import {ISettler} from "../../utils/Venues.sol";

/// @notice Paper's 0x: `exec` on paper's holder hands the trader's tokens to paper's Settler, which runs its actions
/// and pays the recipient at least the minimum. The trader sells 1 AAPL ($200) for USDC.
contract PaperZeroExTest is PaperTest {
    function setUp() public override {
        super.setUp();
        MintableToken(stock(AAPL)).mint(trader, 1e8);
        vm.prank(trader);
        MintableToken(stock(AAPL)).approve(paper.allowanceHolder, 1e8);
    }

    function test_aSettlementPaysTheRecipientAtLeastTheMinimum() public {
        call(execData(slippage(trader, 199e6), 1e8));

        assertEq(balanceOf(paper.usdc, trader), 100_000e6 + 199_940_000);
        assertEq(balanceOf(stock(AAPL), trader), 0);
        assertEq(MintableToken(stock(AAPL)).allowance(trader, paper.allowanceHolder), 0, "the approval spent");
    }

    function test_lessThanTheMinimumIsRefusedAs0xDoes() public {
        bytes memory data = execData(slippage(trader, 200e6), 1e8);

        vm.expectRevert(abi.encodeWithSelector(PaperSettler.TooMuchSlippage.selector, paper.usdc, 200e6, 199_940_000));
        call(data);
    }

    function test_aSettlementWithoutSlippageTermsIsRefused() public {
        bytes memory data = execData(ISettler.AllowedSlippage(address(0), address(0), 0), 1e8);

        vm.expectRevert(PaperSettler.Unsupported.selector);
        call(data);
    }

    function test_theSettlerCalledDirectlyIsRefused() public {
        vm.expectRevert(PaperSettler.Unsupported.selector);
        PaperSettler(paper.settler).execute(PaperSettler.AllowedSlippage(trader, paper.usdc, 1), new bytes[](0), 0);
    }

    function test_actionsTakingMoreThanTheExecIsRefused() public {
        bytes memory data = execData(slippage(trader, 1), 0.5e8);

        vm.expectRevert(PaperAllowanceHolder.AllowanceExceeded.selector);
        call(data);
    }

    function test_anExecOfATargetWithoutCodeIsRefused() public {
        vm.expectRevert(PaperAllowanceHolder.Unsupported.selector);
        vm.prank(trader);
        PaperAllowanceHolder(paper.allowanceHolder)
            .exec(paper.settler, stock(AAPL), 1e8, payable(makeAddr("no code")), "");
    }

    function test_nothingCanBeTakenOutsideAnExec() public {
        vm.prank(paper.settler);
        vm.expectRevert(PaperAllowanceHolder.AllowanceExceeded.selector);
        PaperAllowanceHolder(paper.allowanceHolder).transferFrom(stock(AAPL), trader, paper.settler, 1);
    }

    function test_itsCalldataReadsAs0xsDoesForTheAgentsCheck() public {
        CallsHarness calls = new CallsHarness();

        (bool ok, Swap memory read) = calls.zeroEx(execData(slippage(trader, 199e6), 1e8), trader, paper.settler);

        assertTrue(ok);
        assertEq(abi.encode(read), abi.encode(Swap(stock(AAPL), 1e8, paper.usdc)));
    }

    function slippage(address recipient, uint256 minOut) internal view returns (ISettler.AllowedSlippage memory) {
        return ISettler.AllowedSlippage(recipient, paper.usdc, minOut);
    }

    /// @dev `exec` of `allowed` AAPL, the Settler's one action selling the whole share.
    function execData(ISettler.AllowedSlippage memory terms, uint256 allowed) internal view returns (bytes memory) {
        PaperPaths.Leg[] memory legs = new PaperPaths.Leg[](1);
        legs[0] = leg(path(stock(AAPL), PaperListing.STOCK_USDC_SPACING, paper.usdc), 1e8);
        return TradeCalls.paperZeroExExec(paper.allowanceHolder, paper.settler, stock(AAPL), allowed, terms, legs).data;
    }

    /// @dev The trader's `exec`, the next call.
    function call(bytes memory data) internal {
        vm.prank(trader);
        (bool ok, bytes memory result) = paper.allowanceHolder.call(data);
        if (!ok) {
            assembly ("memory-safe") {
                revert(add(result, 0x20), mload(result))
            }
        }
    }
}
