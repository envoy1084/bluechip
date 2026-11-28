// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {MintableToken} from "./MintableToken.sol";

/// @title TestCbBtc
/// @notice Paper's bitcoin, 8 decimals like Coinbase's cbBTC: a hop of paper paths (MSTR's deepest pool on Base is
/// against cbBTC), priced by paper's BTC feed.
contract TestCbBtc is MintableToken {
    constructor(address owner_) MintableToken(owner_) {}

    function name() public pure override returns (string memory) {
        return "Test Coinbase Wrapped BTC";
    }

    function symbol() public pure override returns (string memory) {
        return "cbBTC";
    }

    function decimals() public pure override returns (uint8) {
        return 8;
    }
}
