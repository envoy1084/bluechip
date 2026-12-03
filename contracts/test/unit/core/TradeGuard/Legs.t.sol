// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {VALIDATION_FAILED, VALIDATION_SUCCESS} from "namera/policies/lib/PolicyBase.sol";
import {UserOpCalls} from "namera/policies/lib/UserOpCalls.sol";

import {TradeGuard} from "../../../../src/core/TradeGuard.sol";
import {AgentConfig} from "../../../../src/core/libraries/AgentConfig.sol";
import {Allowances} from "../../../../src/core/libraries/Allowances.sol";
import {LegTest} from "../../../utils/LegTest.sol";
import {TestToken} from "../../../utils/StandIns.sol";
import {TradeCalls} from "../../../utils/TradeCalls.sol";

/// @notice Legs of every shape: a venue that pulls through Permit2 (two setup calls, an allowance the guard can't read
/// as an ERC-20's), a vault redeemed with no setup at all, and what the guard refuses in a setup whatever an adapter
/// accepts (through a lax adapter that accepts any).
contract LegsTest is LegTest {
    function setUp() public override {
        super.setUp();
        configure(agent(PERMIT));
    }

    // Permit2.

    function test_aPermit2BuyPasses() public {
        assertEq(validate(permitBuy(100e6)), VALIDATION_SUCCESS);
    }

    function test_aPermit2BuyOnTheAccountsStandingApprovalPasses() public {
        assertEq(validate(permitOnly(100e6)), VALIDATION_SUCCESS);
    }

    function test_aPermit2AllowanceOfAnotherAmountFails() public {
        UserOpCalls.Call[] memory calls = permitBuy(100e6);
        calls[1] = permitApproval(address(usdc), 101e6);
        assertEq(validate(calls), VALIDATION_FAILED);
    }

    function test_aPermit2BuyRunsAndLeavesNoAllowance() public {
        run(permitBuy(100e6));

        (uint160 allowed,,) = permit2.allowance(account, address(usdc), address(permitRouter));
        assertEq(allowed, 0, "Permit2's");
        assertEq(usdc.allowance(account, address(permit2)), 0, "the token's");
        assertEq(stocks[0].balanceOf(account), 1e8);
    }

    function test_aPermit2AllowanceLeftIsRefused() public {
        vm.prank(account);
        usdc.approve(address(permit2), type(uint256).max);
        permitRouter.setShort(1e6);

        bytes memory context = pre(permitOnly(100e6));
        vm.expectRevert(
            abi.encodeWithSelector(
                Allowances.AllowanceLeft.selector,
                address(permit2),
                abi.encodeWithSignature(
                    "allowance(address,address,address)", account, address(usdc), address(permitRouter)
                )
            )
        );
        post(context);
    }

    function test_theTokensAllowanceToPermit2LeftIsRefused() public {
        permitRouter.setShort(1e6);

        bytes memory context = pre(permitBuy(100e6));
        vm.expectRevert(
            abi.encodeWithSelector(
                Allowances.AllowanceLeft.selector,
                address(usdc),
                abi.encodeWithSelector(usdc.allowance.selector, account, address(permit2))
            )
        );
        post(context);
    }

    // No setup.

    function test_aRedemptionWithNoSetupPasses() public {
        configure(agent(VAULT));
        assertEq(validate(redeem(1e8)), VALIDATION_SUCCESS);
    }

    function test_aRedemptionRunsWithNoSetup() public {
        configure(agent(VAULT));
        run(redeem(1e8));
        assertEq(usdc.balanceOf(account), 10_100e6);
    }

    // Legs at several venues.

    function test_legsAtTwoVenuesPassTogether() public {
        UserOpCalls.Call[] memory calls = join(buy(address(stocks[1]), 100e6, 0.5e8), permitBuy(100e6));
        assertEq(validate(calls), VALIDATION_SUCCESS);
    }

    function test_legsAtTwoVenuesCountAsTwoLegs() public {
        AgentConfig.Init memory init = agent(PERMIT);
        init.maxLegs = 1;
        configure(init);

        UserOpCalls.Call[] memory calls = join(buy(address(stocks[1]), 100e6, 0.5e8), permitBuy(100e6));
        assertEq(validate(calls), VALIDATION_FAILED);
    }

    function test_legsAtTwoVenuesRunTogether() public {
        run(join(buy(address(stocks[1]), 100e6, 0.5e8), permitBuy(100e6)));
        assertEq(stocks[0].balanceOf(account), 1e8, "through Permit2");
        assertEq(stocks[1].balanceOf(account), 0.5e8, "through Slipstream");
    }

    // The setup's shape.

    function test_threeSetupCallsPass() public {
        configure(agent(LAX));
        assertEq(validate(join(permitApprovals(1), permitBuy(100e6))), VALIDATION_SUCCESS);
    }

    function test_fourSetupCallsFail() public {
        configure(agent(LAX));
        assertEq(validate(join(permitApprovals(2), permitBuy(100e6))), VALIDATION_FAILED);
    }

    function test_aSetupWithNoVenueCallAfterItFails() public {
        UserOpCalls.Call[] memory calls = join(permitBuy(100e6), permitApprovals(1));
        assertEq(validate(calls), VALIDATION_FAILED);
    }

    // What the guard refuses in a setup, whatever the adapter accepts.

    function test_aSetupTransferringTheInputAwayFails() public {
        configure(agent(LAX));
        UserOpCalls.Call[] memory calls = permitBuy(100e6);
        calls[0] = UserOpCalls.Call(address(usdc), 0, abi.encodeCall(usdc.transfer, (makeAddr("someone"), 1e6)));
        assertEq(validate(calls), VALIDATION_FAILED);
    }

    function test_aSetupApprovingAnotherOfTheAgentsAssetsFails() public {
        configure(agent(LAX));
        UserOpCalls.Call[] memory calls = permitBuy(100e6);
        calls[0] = TradeCalls.approve(address(stocks[1]), address(permit2), 1e8);
        assertEq(validate(calls), VALIDATION_FAILED);
    }

    function test_aSetupApprovingATokenThatIsntTheAgentsFails() public {
        configure(agent(LAX));
        UserOpCalls.Call[] memory calls = permitBuy(100e6);
        calls[0] = TradeCalls.approve(address(new TestToken("OTHER", 18)), address(permit2), 1e18);
        assertEq(validate(calls), VALIDATION_FAILED);
    }

    function test_aSetupCallingAnotherOfTheAgentsAssetsFails() public {
        configure(agent(LAX));
        UserOpCalls.Call[] memory calls = permitBuy(100e6);
        calls[0] = UserOpCalls.Call(address(stocks[1]), 0, abi.encodeCall(usdc.transfer, (makeAddr("someone"), 1)));
        assertEq(validate(calls), VALIDATION_FAILED);
    }

    function test_aLegItsAdapterNoLongerReadsRevertsBeforeTheCalls() public {
        configure(agent(LAX));
        laxVenue.setRefuses(true);

        vm.expectRevert(abi.encodeWithSelector(Allowances.UnreadableLeg.selector, 1));
        vm.prank(hook);
        guard.preCheck(EXECUTION, account, TradeCalls.execute(permitOnly(100e6), block.timestamp));
    }

    // Helpers.

    /// @dev `count` allowances of stock 2 to the router on Permit2: setup calls a lax adapter accepts.
    function permitApprovals(uint256 count) internal view returns (UserOpCalls.Call[] memory calls) {
        calls = new UserOpCalls.Call[](count);
        for (uint256 i; i < count; ++i) {
            calls[i] = permitApproval(address(stocks[2]), 1);
        }
    }
}
