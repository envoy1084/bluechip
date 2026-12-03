// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {UserOpCalls} from "namera/policies/lib/UserOpCalls.sol";

import {AgentConfig} from "../../src/core/libraries/AgentConfig.sol";
import {Catalog} from "../../src/core/libraries/Catalog.sol";
import {GuardTest} from "./GuardTest.sol";
import {TestPermit2, TestPermitRouter, TestPermitVenue, TestVault, TestVaultVenue} from "./LegStandIns.sol";
import {Rules} from "./Rules.sol";
import {TradeCalls} from "./TradeCalls.sol";

/// @notice `GuardTest` with a catalog listing legs of every shape beside its own: a router that pulls through Permit2
/// (with a strict adapter and a lax one that accepts any setup), and a vault whose unpriced shares are redeemed with no
/// setup. The account holds 10 of the vault's shares, and the Permit2 router buys stock 0 at its feed's $100.
abstract contract LegTest is GuardTest {
    uint8 internal constant VAULT_SHARES = 5;
    uint8 internal constant PERMIT = 3;
    uint8 internal constant LAX = 4;
    uint8 internal constant VAULT = 5;
    uint48 internal constant EXPIRY = uint48(NOW + 1 hours);

    TestPermit2 internal permit2;
    TestPermitRouter internal permitRouter;
    TestPermitVenue internal laxVenue;
    TestVault internal vault;

    function setUp() public virtual override {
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
            Catalog.Asset(address(vault), Catalog.Price(Catalog.UNPRICED, Catalog.ALWAYS, address(0)), 0);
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

        // $100 a share, as stock 0's feed says.
        permitRouter.setRate(address(usdc), address(stocks[0]), 1e18);
        vault.setCashPerShare(100e6);
        vault.mint(account, 10e8);
    }

    /// @dev The trader, with the vault's shares tradable and `venue` beside Slipstream.
    function agent(uint8 venue) internal view returns (AgentConfig.Init memory init) {
        init = trader();
        init.assets = new uint16[](4);
        (init.assets[0], init.assets[1], init.assets[2], init.assets[3]) = (STOCK0, STOCK1, STOCK2, VAULT_SHARES);
        init.tradable = 0xB;
        init.venues = new uint8[](2);
        (init.venues[0], init.venues[1]) = (SLIPSTREAM, venue);
        // The vault's shares are unpriced: unit limits bound their sales.
        uint128[] memory limits = new uint128[](4);
        (limits[0], limits[1], limits[2], limits[3]) = (1e20, 1e20, 1e20, 1e20);
        init.ruleSets[0].rules = abi.encodePacked(init.ruleSets[0].rules, Rules.unitLimits(limits, limits));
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

    function swap(uint256 cost) internal view returns (UserOpCalls.Call memory) {
        bytes memory data = abi.encodeCall(TestPermitRouter.swap, (address(usdc), address(stocks[0]), cost, account, 1));
        return UserOpCalls.Call(address(permitRouter), 0, data);
    }

    function redeem(uint256 shares) internal view returns (UserOpCalls.Call[] memory calls) {
        calls = new UserOpCalls.Call[](1);
        calls[0] = UserOpCalls.Call(address(vault), 0, abi.encodeCall(TestVault.redeem, (shares, account, 1)));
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
