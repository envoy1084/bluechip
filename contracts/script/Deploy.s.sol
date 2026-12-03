// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {Script, console2} from "forge-std/Script.sol";

import {ContractSpec, Contracts} from "./config/Contracts.sol";
import {Preflight} from "./lib/Preflight.sol";

/// @notice Deploys every one of bluechip's contracts missing on Base or a local copy of it (the devnet, an Anvil fork),
/// over Base's USDC and sequencer feed. Safe to re-run: deployed contracts are skipped. Paper deploys with
/// `PaperDeploy.s.sol`. `node scripts/bin.ts contracts record` then writes `deployments/<chainId>.json`.
/// Usage: OPERATOR_PRIVATE_KEY=<key> forge script script/Deploy.s.sol --rpc-url <url> [--broadcast] (or a sender
/// forge is given; addresses are CREATE2's, whoever sends)
contract Deploy is Script {
    error PreflightFailed(uint256 chainId);
    error UnsupportedChain(uint256 chainId);

    function run() external {
        if (block.chainid != Contracts.BASE && block.chainid != Contracts.LOCAL) {
            revert UnsupportedChain(block.chainid);
        }
        if (!Preflight.ok(Preflight.run(), block.chainid)) revert PreflightFailed(block.chainid);

        ContractSpec[] memory specs = Contracts.all();
        uint256 key = vm.envOr("OPERATOR_PRIVATE_KEY", uint256(0));
        if (key == 0) vm.startBroadcast();
        else vm.startBroadcast(key);
        for (uint256 i = 0; i < specs.length; ++i) {
            console2.log(specs[i].label, Contracts.deploy(specs[i]));
        }
        vm.stopBroadcast();
    }
}
