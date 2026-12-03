// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

/// @title IERC165
/// @notice ERC-165: what a plug-in says it is. Catalogs and configurations are refused when a plug-in they list doesn't
/// answer for its interface, so a wrong address fails when it's published, never at a trade.
interface IERC165 {
    function supportsInterface(bytes4 interfaceId) external view returns (bool);
}
