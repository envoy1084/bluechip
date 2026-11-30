// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

/// @notice `StandardRules`' encoding of an agent's rules, built the way `packages/chain` will: each rule's kind, its
/// body's length and its body, concatenated in the order they run. Values are USD × 1e18 where they're dollars.
library Rules {
    function tradeSize(uint128 minTrade, uint128 maxTrade) internal pure returns (bytes memory) {
        return _rule(1, abi.encodePacked(minTrade, maxTrade));
    }

    function fairPrice(uint16 collarBps, uint16 pausedCollarBps) internal pure returns (bytes memory) {
        return _rule(2, abi.encodePacked(collarBps, pausedCollarBps));
    }

    function stockCap(uint16 maxBps) internal pure returns (bytes memory) {
        return _rule(3, abi.encodePacked(maxBps));
    }

    function cashReserve(uint16 minBps) internal pure returns (bytes memory) {
        return _rule(4, abi.encodePacked(minBps));
    }

    function stopLossFloor(uint128[] memory floors) internal pure returns (bytes memory body) {
        for (uint256 i; i < floors.length; ++i) {
            body = abi.encodePacked(body, floors[i]);
        }
        return _rule(5, body);
    }

    function rebalance(
        uint16 cashTargetBps,
        uint16[] memory targets,
        uint16 bandBps,
        uint16 overshootBps,
        uint16 progressBps,
        uint16 collarBps
    ) internal pure returns (bytes memory body) {
        body = abi.encodePacked(cashTargetBps, bandBps, overshootBps, progressBps, collarBps);
        for (uint256 i; i < targets.length; ++i) {
            body = abi.encodePacked(body, targets[i]);
        }
        return _rule(6, body);
    }

    function slippageBudget(uint128 budget, uint32 window) internal pure returns (bytes memory) {
        return _rule(7, abi.encodePacked(budget, window));
    }

    function unitLimits(uint128[] memory perOperation, uint128[] memory perDay)
        internal
        pure
        returns (bytes memory body)
    {
        for (uint256 i; i < perOperation.length; ++i) {
            body = abi.encodePacked(body, perOperation[i]);
        }
        for (uint256 i; i < perDay.length; ++i) {
            body = abi.encodePacked(body, perDay[i]);
        }
        return _rule(8, body);
    }

    function _rule(uint8 kind, bytes memory body) private pure returns (bytes memory) {
        // forge-lint: disable-next-line(unsafe-typecast)
        return abi.encodePacked(kind, uint16(body.length), body);
    }
}
