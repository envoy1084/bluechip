// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {TradeConfig} from "../../src/lib/TradeConfig.sol";
import {Leg} from "../../src/lib/calls/CallArgs.sol";
import {KyberCalls} from "../../src/lib/calls/KyberCalls.sol";
import {SlipstreamCalls} from "../../src/lib/calls/SlipstreamCalls.sol";
import {ZeroExCalls} from "../../src/lib/calls/ZeroExCalls.sol";

/// @notice The call decoders as external functions, with a configuration packed from `TradeConfig.Init`, so their tests
/// feed them calldata directly, including calldata no encoder would produce.
contract CallsHarness {
    bytes internal config;

    function configure(bytes calldata initData, address usdc) external {
        config = TradeConfig.pack(initData, usdc);
    }

    function single(bytes calldata data, address account) external view returns (bool, Leg memory) {
        return SlipstreamCalls.single(data, account, config);
    }

    function path(bytes calldata data, address account) external view returns (bool, Leg memory) {
        return SlipstreamCalls.path(data, account, config);
    }

    function kyber(bytes calldata data, address account) external pure returns (bool, Leg memory) {
        return KyberCalls.swap(data, account);
    }

    function zeroEx(bytes calldata data, address account, address settler) external pure returns (bool, Leg memory) {
        return ZeroExCalls.exec(data, account, settler);
    }
}
