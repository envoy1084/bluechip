// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {Vm} from "forge-std/Vm.sol";

import {DeterministicDeployer} from "../lib/DeterministicDeployer.sol";

/// @param label Versioned name; the CREATE2 salt is `keccak256(label)`. The address also follows the bytecode and
/// arguments, so changed code always lands at a new address. Labels are `v0` until the external audit, then `v1`; after
/// that a change gets a new label (a plug-in's own, its core's untouched), so a label names one deployed code for good.
/// @param artifact Foundry artifact identifier, e.g. "TradeGuard.sol:TradeGuard".
/// @param args The ABI-encoded constructor arguments, which differ by network.
struct ContractSpec {
    string label;
    string artifact;
    bytes args;
}

/// @notice What one network's catalog is built over: its USDC and Chainlink's sequencer uptime feed (with the grace
/// after the sequencer comes back).
struct Network {
    uint256 chainId;
    address usdc;
    address sequencerFeed;
    uint256 sequencerGrace;
}

/// @notice bluechip's contracts, in deployment order, and where each goes: the same address on every network.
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
    /// @notice Namera's `SessionHook`, at the same address on every network: the only hook an agent's configuration may
    /// name.
    address internal constant SESSION_HOOK = 0xC4a0D4dB5F4f51E19F4D164389Dbdd35c9743519;

    Vm private constant VM = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));

    function base() internal pure returns (Network memory) {
        return Network(BASE, BASE_USDC, BASE_SEQUENCER_FEED, SEQUENCER_GRACE);
    }

    /// @notice bluechip's contracts, `Catalogs` first, then the guard's modules before it. None takes a network's address
    /// (`AgentConfigs` takes `Catalogs'`, the guard its modules', the same everywhere), so each is at the same address on every network: what differs by network is a catalog (which
    /// lists `BpsFee` with that network's fee recipient and maximum).
    function all() internal view returns (ContractSpec[] memory specs) {
        specs = new ContractSpec[](10);
        specs[0] = ContractSpec("bluechip.catalogs.v0", "Catalogs.sol:Catalogs", "");
        specs[1] =
            ContractSpec("bluechip.agent-configs.v0", "AgentConfigs.sol:AgentConfigs", abi.encode(addressOf(specs[0])));
        specs[2] = ContractSpec("bluechip.pricing.v0", "Pricing.sol:Pricing", "");
        specs[3] = ContractSpec(
            "bluechip.trade-guard.v0",
            "TradeGuard.sol:TradeGuard",
            abi.encode(addressOf(specs[1]), addressOf(specs[2]), SESSION_HOOK)
        );
        specs[4] = ContractSpec("bluechip.standard-rules.v0", "StandardRules.sol:StandardRules", "");
        specs[5] = ContractSpec("bluechip.slipstream-venue.v0", "SlipstreamVenue.sol:SlipstreamVenue", "");
        specs[6] = ContractSpec("bluechip.kyber-venue.v0", "KyberVenue.sol:KyberVenue", "");
        specs[7] = ContractSpec("bluechip.zerox-venue.v0", "ZeroExVenue.sol:ZeroExVenue", "");
        specs[8] = ContractSpec(
            "bluechip.recovery-delay-policy.v0",
            "RecoveryDelayPolicy.sol:RecoveryDelayPolicy",
            abi.encode(SMART_SESSION)
        );
        specs[9] = ContractSpec("bluechip.bps-fee.v0", "BpsFee.sol:BpsFee", "");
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
