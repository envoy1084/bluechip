// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

/// @notice The reads `TradeGuard` makes on every operation (ERC-20 `balanceOf` and `allowance`, Chainlink's
/// `latestRoundData`) as bare `staticcall`s with fixed return sizes: about 250 gas less each than through an interface,
/// which checks the target's code size and ABI-decodes the result.
/// @dev Each read uses memory past the free memory pointer without moving it, so it leaves Solidity's memory as it was.
library TokenReads {
    /// @notice A token or feed didn't answer a read: the guard can't judge the operation, so it refuses it.
    error ReadFailed(address target);

    /// @dev `balanceOf(address)`, `allowance(address,address)`, `latestRoundData()`.
    bytes4 private constant BALANCE_OF = 0x70a08231;
    bytes4 private constant ALLOWANCE = 0xdd62ed3e;
    bytes4 private constant LATEST_ROUND_DATA = 0xfeaf968c;

    function balanceOf(address token, address account) internal view returns (uint256 amount) {
        bool ok;
        assembly ("memory-safe") {
            let input := mload(0x40)
            mstore(input, BALANCE_OF)
            mstore(add(input, 0x04), account)
            // The call first: Yul evaluates arguments right to left, so `returndatasize` must be read after it.
            ok := staticcall(gas(), token, input, 0x24, input, 0x20)
            ok := and(ok, gt(returndatasize(), 0x1f))
            amount := mload(input)
        }
        if (!ok) revert ReadFailed(token);
    }

    function allowance(address token, address owner, address spender) internal view returns (uint256 amount) {
        bool ok;
        assembly ("memory-safe") {
            let input := mload(0x40)
            mstore(input, ALLOWANCE)
            mstore(add(input, 0x04), owner)
            mstore(add(input, 0x24), spender)
            ok := staticcall(gas(), token, input, 0x44, input, 0x20)
            ok := and(ok, gt(returndatasize(), 0x1f))
            amount := mload(input)
        }
        if (!ok) revert ReadFailed(token);
    }

    /// @notice A Chainlink feed's latest answer, when its round started, and when it was updated.
    function latestRound(address feed) internal view returns (int256 answer, uint256 startedAt, uint256 updatedAt) {
        bool ok;
        assembly ("memory-safe") {
            let output := mload(0x40)
            mstore(output, LATEST_ROUND_DATA)
            // `(roundId, answer, startedAt, updatedAt, answeredInRound)`.
            ok := staticcall(gas(), feed, output, 0x04, output, 0xa0)
            ok := and(ok, gt(returndatasize(), 0x9f))
            answer := mload(add(output, 0x20))
            startedAt := mload(add(output, 0x40))
            updatedAt := mload(add(output, 0x60))
        }
        if (!ok) revert ReadFailed(feed);
    }
}
