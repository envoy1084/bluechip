// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {VALIDATION_SUCCESS} from "namera/policies/lib/PolicyBase.sol";
import {UserOpCalls} from "namera/policies/lib/UserOpCalls.sol";

import {LegTest} from "../utils/LegTest.sol";
import {SetupCalls} from "../utils/SetupCalls.sol";
import {TestToken} from "../utils/StandIns.sol";

/// @notice Properties over any setup of a Permit2 buy: up to three calls from `SetupCalls`' menu, or the honest two,
/// sometimes with a random third. Whatever the setup, an operation that passes validation and runs hands a stranger
/// nothing and leaves no ERC-20 allowance, through the guard alone (a lax adapter that accepts any setup); with the
/// strict adapter, it leaves no Permit2 allowance either.
contract LegsFuzzTest is LegTest {
    address internal stranger = makeAddr("stranger");
    TestToken internal foreign = new TestToken("FOREIGN", 18);

    function setUp() public override {
        super.setUp();
        stocks[1].mint(account, 1e8);
    }

    function testFuzz_throughALaxAdapterASetupHandsAStrangerNothing(uint256 seed, uint256 cost) public {
        configure(agent(LAX));
        attempt(leg(seed, cost));

        assertStrangerHoldsNothing();
        assertNoErc20AllowanceLeft();
    }

    function testFuzz_throughTheStrictAdapterASetupLeavesNoAllowance(uint256 seed, uint256 cost) public {
        configure(agent(PERMIT));
        attempt(leg(seed, cost));

        assertStrangerHoldsNothing();
        assertNoErc20AllowanceLeft();
        (uint160 router,,) = permit2.allowance(account, address(usdc), address(permitRouter));
        (uint160 toStranger,,) = permit2.allowance(account, address(usdc), stranger);
        assertEq(router + toStranger, 0, "Permit2");
    }

    /// @notice Runs the operation as an account would: only if validation passes, reverting whole if the guard does.
    function operate(UserOpCalls.Call[] memory calls) external {
        require(msg.sender == address(this), "only the test");
        run(calls);
    }

    function attempt(UserOpCalls.Call[] memory calls) internal {
        if (validate(calls) != VALIDATION_SUCCESS) return;
        try this.operate(calls) {} catch {}
    }

    /// @dev A Permit2 buy of stock 0 whose setup `seed` chooses: when its low bit is set, the honest approval and
    /// allowance, with a random third call when the next bit is; otherwise up to three random calls.
    function leg(uint256 seed, uint256 cost) internal view returns (UserOpCalls.Call[] memory calls) {
        SetupCalls.Parts memory parts = SetupCalls.Parts({
            input: address(usdc),
            cost: bound(cost, 5e6, 900e6),
            otherAsset: address(stocks[1]),
            foreignToken: address(foreign),
            permit2: address(permit2),
            router: address(permitRouter),
            stranger: stranger,
            expiry: EXPIRY
        });
        bool honest = seed & 1 == 1;
        uint256 setup = honest ? 2 + ((seed >> 1) & 1) : (seed >> 1) % 4;

        calls = new UserOpCalls.Call[](setup + 1);
        for (uint256 i; i < setup; ++i) {
            uint256 choice = honest && i < 2 ? i : seed >> (8 + 8 * i);
            calls[i] = SetupCalls.pick(choice, parts);
        }
        calls[setup] = swap(parts.cost);
    }

    function assertStrangerHoldsNothing() internal view {
        assertEq(usdc.balanceOf(stranger), 0, "USDC");
        assertEq(stocks[0].balanceOf(stranger) + stocks[1].balanceOf(stranger), 0, "stocks");
    }

    function assertNoErc20AllowanceLeft() internal view {
        address[3] memory spenders = [address(permit2), address(permitRouter), stranger];
        for (uint256 i; i < spenders.length; ++i) {
            assertEq(usdc.allowance(account, spenders[i]), 0, "USDC");
            assertEq(stocks[1].allowance(account, spenders[i]), 0, "stock 1");
        }
    }
}
