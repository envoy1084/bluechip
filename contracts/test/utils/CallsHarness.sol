// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {Swap} from "../../src/lib/calls/CallArgs.sol";
import {KyberCalls} from "../../src/lib/calls/KyberCalls.sol";
import {SlipstreamCalls} from "../../src/lib/calls/SlipstreamCalls.sol";
import {ZeroExCalls} from "../../src/lib/calls/ZeroExCalls.sol";

/// @notice The call decoders as external functions, with a list of pools, so their tests feed them calldata directly,
/// including calldata no encoder would produce.
contract CallsHarness {
    bytes internal pools;

    function configure(bytes calldata listed) external {
        pools = listed;
    }

    function single(bytes calldata data, address account) external view returns (bool, Swap memory) {
        return SlipstreamCalls.single(data, account, pools);
    }

    function path(bytes calldata data, address account) external view returns (bool, Swap memory) {
        return SlipstreamCalls.path(data, account, pools);
    }

    function kyber(bytes calldata data, address account) external pure returns (bool, Swap memory) {
        return KyberCalls.swap(data, account);
    }

    function zeroEx(bytes calldata data, address account, address settler) external pure returns (bool, Swap memory) {
        return ZeroExCalls.exec(data, account, settler);
    }
}
