// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {SSTORE2} from "solady/utils/SSTORE2.sol";

import {GuardConfig} from "../../src/lib/GuardConfig.sol";
import {TradeConfig} from "../../src/lib/TradeConfig.sol";

/// @notice The contracts' own packing of a configuration and where a policy stores it, for the shared encodings
/// (`test/encodings.json`) the TypeScript encoders must match.
contract EncodingsHarness {
    function packTrade(bytes calldata initData, address usdc) external pure returns (bytes memory) {
        return TradeConfig.pack(initData, usdc);
    }

    function packGuard(bytes calldata initData, address usdc) external pure returns (bytes memory) {
        return GuardConfig.pack(initData, usdc);
    }

    function pointer(bytes memory packed, address policy) external pure returns (address) {
        return SSTORE2.predictCounterfactualAddress(packed, 0, policy);
    }
}
