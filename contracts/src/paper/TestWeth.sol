// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {MintableToken} from "./MintableToken.sol";

/// @title TestWeth
/// @notice Paper's ether, a plain ERC-20 with 18 decimals like Base's WETH: a hop of paper paths, priced by paper's ETH
/// feed. Not redeemable for ether.
contract TestWeth is MintableToken {
    constructor(address owner_) MintableToken(owner_) {}

    function name() public pure override returns (string memory) {
        return "Test Wrapped Ether";
    }

    function symbol() public pure override returns (string memory) {
        return "WETH";
    }
}
