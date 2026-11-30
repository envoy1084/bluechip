// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {Test} from "forge-std/Test.sol";

import {Deploy} from "../../script/Deploy.s.sol";
import {ContractSpec, Contracts} from "../../script/config/Contracts.sol";
import {DeterministicDeployer} from "../../script/lib/DeterministicDeployer.sol";
import {Preflight} from "../../script/lib/Preflight.sol";

/// @notice `Deploy.s.sol` against Base itself (a fork at the fixtures' block), as a dry run of the mainnet deploy: its
/// pre-flight checks pass on the real node, and it deploys every contract at its predicted address, once.
contract DeployForkTest is Test {
    uint256 internal constant BLOCK = 63_237_720;

    function setUp() public {
        vm.createSelectFork("base", BLOCK);
    }

    function testFork_baseHasEverythingBluechipNeeds() public {
        assertTrue(Preflight.ok(Preflight.run(), Contracts.BASE));
    }

    function testFork_aChainWithoutTheFactoryFailsThePreflight() public {
        vm.etch(DeterministicDeployer.FACTORY, "");

        assertFalse(Preflight.ok(Preflight.run(), Contracts.BASE));
    }

    function testFork_theDeployPlacesEveryContractWhereItsPredicted() public {
        new Deploy().run();

        ContractSpec[] memory specs = Contracts.all(Contracts.base());
        for (uint256 i = 0; i < specs.length; ++i) {
            assertGt(Contracts.addressOf(specs[i]).code.length, 0, specs[i].label);
        }
    }
}
