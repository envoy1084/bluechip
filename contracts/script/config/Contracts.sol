// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {Vm} from "forge-std/Vm.sol";

import {DeterministicDeployer} from "../lib/DeterministicDeployer.sol";

/// @param label Versioned name; the CREATE2 salt is `keccak256(label)`. The address also follows the bytecode and
/// arguments, so changed code always lands at a new address. Labels stay `v1` until Base mainnet; after it, a change
/// gets a new label, so a version names one deployed code for good.
/// @param artifact Foundry artifact identifier, e.g. "TradeGuard.sol:TradeGuard".
/// @param args The ABI-encoded constructor arguments, which differ by network.
struct ContractSpec {
    string label;
    string artifact;
    bytes args;
}

/// @notice What bluechip's contracts are built over on one network: its USDC and Chainlink's sequencer uptime feed
/// (with the grace after the sequencer comes back).
struct Network {
    uint256 chainId;
    address usdc;
    address sequencerFeed;
    uint256 sequencerGrace;
}

/// @notice bluechip's contracts, in deployment order, and where each goes. Base and the devnet (a copy of Base) share
/// the arguments, so the addresses; paper's are built over paper's USDC and sequencer stub, so they differ.
library Contracts {
    uint256 internal constant BASE = 8453;
    uint256 internal constant BASE_SEPOLIA = 84_532;
    /// @dev Anvil, and the devnet: Base's state at Base's addresses.
    uint256 internal constant LOCAL = 31_337;

    /// @notice Base's USDC and Chainlink's L2 sequencer uptime feed on Base.
    address internal constant BASE_USDC = 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913;
    address internal constant BASE_SEQUENCER_FEED = 0xBCF85224fc0756B9Fa45aA7892530B47e10b6433;
    /// @notice Chainlink's recommendation: prices aren't trusted for an hour after the sequencer comes back.
    uint256 internal constant SEQUENCER_GRACE = 1 hours;
    /// @notice Namera's Smart Sessions, at the same address on every network: the only caller `RecoveryDelayPolicy`
    /// lets consume a recovery request.
    address internal constant SMART_SESSION = 0x32651a86C9da0C494f6DE9F0A681c5f083f999f4;

    Vm private constant VM = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));

    function base() internal pure returns (Network memory) {
        return Network(BASE, BASE_USDC, BASE_SEQUENCER_FEED, SEQUENCER_GRACE);
    }

    function all(Network memory network) internal pure returns (ContractSpec[] memory specs) {
        specs = new ContractSpec[](3);
        specs[0] = ContractSpec("bluechip.trade-policy.v1", "TradePolicy.sol:TradePolicy", abi.encode(network.usdc));
        specs[1] = ContractSpec(
            "bluechip.trade-guard.v1",
            "TradeGuard.sol:TradeGuard",
            abi.encode(network.usdc, network.sequencerFeed, network.sequencerGrace)
        );
        specs[2] = ContractSpec(
            "bluechip.recovery-delay-policy.v1",
            "RecoveryDelayPolicy.sol:RecoveryDelayPolicy",
            abi.encode(SMART_SESSION)
        );
    }

    function salt(ContractSpec memory spec) internal pure returns (bytes32) {
        return keccak256(bytes(spec.label));
    }

    function initcode(ContractSpec memory spec) internal view returns (bytes memory) {
        return abi.encodePacked(VM.getCode(spec.artifact), spec.args);
    }

    function addressOf(ContractSpec memory spec) internal view returns (address) {
        return DeterministicDeployer.computeAddress(salt(spec), keccak256(initcode(spec)));
    }

    function deploy(ContractSpec memory spec) internal returns (address) {
        return DeterministicDeployer.deploy(salt(spec), initcode(spec));
    }
}
