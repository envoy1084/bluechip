// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {VALIDATION_FAILED, VALIDATION_SUCCESS} from "namera/policies/lib/PolicyBase.sol";
import {UserOpCalls} from "namera/policies/lib/UserOpCalls.sol";

import {TradeGuard} from "../../../src/TradeGuard.sol";
import {AgentConfig} from "../../../src/lib/AgentConfig.sol";
import {Catalog} from "../../../src/lib/Catalog.sol";
import {GuardTest} from "../../utils/GuardTest.sol";
import {TestPermit2, TestPermitRouter, TestPermitVenue, TestVault, TestVaultVenue} from "../../utils/LegStandIns.sol";
import {TestToken} from "../../utils/StandIns.sol";
import {TradeCalls} from "../../utils/TradeCalls.sol";

/// @notice Legs of every shape: a venue that pulls through Permit2 (two setup calls, an allowance the guard can't read
/// as an ERC-20's), a vault redeemed with no setup at all, and what the guard refuses in a setup whatever an adapter
/// accepts (through a lax adapter that accepts any).
contract LegsTest is GuardTest {
    uint8 internal constant VAULT_SHARES = 5;
    uint8 internal constant PERMIT = 3;
    uint8 internal constant LAX = 4;
    uint8 internal constant VAULT = 5;
    uint48 internal constant EXPIRY = uint48(NOW + 1 hours);

    TestPermit2 internal permit2;
    TestPermitRouter internal permitRouter;
    TestPermitVenue internal laxVenue;
    TestVault internal vault;

    function setUp() public override {
        super.setUp();
        permit2 = new TestPermit2();
        permitRouter = new TestPermitRouter(permit2);
        laxVenue = new TestPermitVenue(true);
        vault = new TestVault(usdc);

        Catalog.Init memory init = catalogInit();
        Catalog.Asset[] memory assets = new Catalog.Asset[](6);
        for (uint256 i; i < 5; ++i) {
            assets[i] = init.assets[i];
        }
        assets[VAULT_SHARES] =
            Catalog.Asset(address(vault), Catalog.Price(Catalog.UNPRICED, Catalog.ALWAYS, address(0)));
        Catalog.Venue[] memory venues = new Catalog.Venue[](6);
        for (uint256 i; i < 3; ++i) {
            venues[i] = init.venues[i];
        }
        bytes memory permitSettings = abi.encodePacked(address(permit2));
        venues[PERMIT] = Catalog.Venue(address(new TestPermitVenue(false)), address(permitRouter), permitSettings);
        venues[LAX] = Catalog.Venue(address(laxVenue), address(permitRouter), permitSettings);
        venues[VAULT] = Catalog.Venue(address(new TestVaultVenue()), address(vault), "");
        (init.assets, init.venues) = (assets, venues);
        catalog = catalogs.publish(abi.encode(init));

        configure(agent(PERMIT));
        // $100 a share, as stock 0's feed says.
        permitRouter.setRate(address(usdc), address(stocks[0]), 1e18);
        vault.setCashPerShare(100e6);
        vault.mint(account, 10e8);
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
                TradeGuard.AllowanceLeft.selector,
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
                TradeGuard.AllowanceLeft.selector,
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

        vm.expectRevert(abi.encodeWithSelector(TradeGuard.UnreadableLeg.selector, 1));
        vm.prank(hook);
        guard.preCheck(SESSION, account, TradeCalls.execute(permitOnly(100e6), block.timestamp));
    }

    // Helpers.

    /// @dev The trader, with the vault's shares tradable and `venue` beside Slipstream.
    function agent(uint8 venue) internal view returns (AgentConfig.Init memory init) {
        init = trader();
        init.assets = new uint8[](4);
        (init.assets[0], init.assets[1], init.assets[2], init.assets[3]) = (STOCK0, STOCK1, STOCK2, VAULT_SHARES);
        init.tradable = 0xB;
        init.venues = new uint8[](2);
        (init.venues[0], init.venues[1]) = (SLIPSTREAM, venue);
    }

    /// @dev Buying stock 0 with `cost` USDC through Permit2: approving Permit2, allowing the router, the swap.
    function permitBuy(uint256 cost) internal view returns (UserOpCalls.Call[] memory calls) {
        calls = new UserOpCalls.Call[](3);
        calls[0] = TradeCalls.approve(address(usdc), address(permit2), cost);
        (calls[1], calls[2]) = (permitApproval(address(usdc), cost), swap(cost));
    }

    /// @dev The same buy on the account's standing approval of Permit2: allowing the router, the swap.
    function permitOnly(uint256 cost) internal view returns (UserOpCalls.Call[] memory calls) {
        calls = new UserOpCalls.Call[](2);
        (calls[0], calls[1]) = (permitApproval(address(usdc), cost), swap(cost));
    }

    function permitApproval(address token, uint256 amount) internal view returns (UserOpCalls.Call memory) {
        // The amounts in these tests fit Permit2's 160 bits.
        // forge-lint: disable-next-line(unsafe-typecast)
        bytes memory data = abi.encodeCall(TestPermit2.approve, (token, address(permitRouter), uint160(amount), EXPIRY));
        return UserOpCalls.Call(address(permit2), 0, data);
    }

    /// @dev `count` allowances of stock 2 to the router on Permit2: setup calls a lax adapter accepts.
    function permitApprovals(uint256 count) internal view returns (UserOpCalls.Call[] memory calls) {
        calls = new UserOpCalls.Call[](count);
        for (uint256 i; i < count; ++i) {
            calls[i] = permitApproval(address(stocks[2]), 1);
        }
    }

    function swap(uint256 cost) internal view returns (UserOpCalls.Call memory) {
        bytes memory data = abi.encodeCall(TestPermitRouter.swap, (address(usdc), address(stocks[0]), cost, 1, account));
        return UserOpCalls.Call(address(permitRouter), 0, data);
    }

    function redeem(uint256 shares) internal view returns (UserOpCalls.Call[] memory calls) {
        calls = new UserOpCalls.Call[](1);
        calls[0] = UserOpCalls.Call(address(vault), 0, abi.encodeCall(TestVault.redeem, (shares, 1, account)));
    }

    function join(UserOpCalls.Call[] memory a, UserOpCalls.Call[] memory b)
        internal
        pure
        returns (UserOpCalls.Call[] memory calls)
    {
        calls = new UserOpCalls.Call[](a.length + b.length);
        for (uint256 i; i < a.length; ++i) {
            calls[i] = a[i];
        }
        for (uint256 i; i < b.length; ++i) {
            calls[a.length + i] = b[i];
        }
    }
}
