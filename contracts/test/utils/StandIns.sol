// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {ERC20} from "solady/tokens/ERC20.sol";

/// @notice Stand-ins at the edge for offline tests of `TradeGuard`: Base's B20 stocks are precompiles and its Chainlink
/// feeds need their state, so neither can be etched. The fork tests run the real ones.
/// @dev A token that can refuse to be read, so a test can show the guard never read it.
contract TestToken is ERC20 {
    string internal _symbol;
    uint8 internal immutable _decimals;
    bool public unreadable;

    constructor(string memory symbol_, uint8 decimals_) {
        _symbol = symbol_;
        _decimals = decimals_;
    }

    function name() public view override returns (string memory) {
        return _symbol;
    }

    function symbol() public view override returns (string memory) {
        return _symbol;
    }

    function decimals() public view override returns (uint8) {
        return _decimals;
    }

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }

    function burn(address from, uint256 amount) external {
        _burn(from, amount);
    }

    function setUnreadable(bool value) external {
        unreadable = value;
    }

    function balanceOf(address owner) public view override returns (uint256) {
        require(!unreadable, "unreadable");
        return super.balanceOf(owner);
    }
}

/// @notice A Chainlink feed whose round a test sets, and which can refuse to be read.
contract TestFeed {
    int256 public answer;
    uint256 public startedAt;
    uint256 public updatedAt;
    bool public unreadable;

    function set(int256 answer_, uint256 startedAt_, uint256 updatedAt_) external {
        answer = answer_;
        startedAt = startedAt_;
        updatedAt = updatedAt_;
    }

    function setUnreadable(bool value) external {
        unreadable = value;
    }

    function latestRoundData() external view returns (uint80, int256, uint256, uint256, uint80) {
        require(!unreadable, "unreadable");
        return (1, answer, startedAt, updatedAt, 1);
    }
}

/// @notice MetaDEX's router for offline tests: `exactInputSingle` takes its input and pays its output at a rate the test
/// sets, so the guard measures a real swap's balance changes.
contract TestRouter {
    struct ExactInputSingleParams {
        address tokenIn;
        address tokenOut;
        int24 tickSpacing;
        address recipient;
        uint256 deadline;
        uint256 amountIn;
        uint256 amountOutMinimum;
        uint160 sqrtPriceLimitX96;
    }

    struct Rate {
        uint256 amountOut;
        uint256 amountIn;
    }

    mapping(address tokenIn => mapping(address tokenOut => Rate)) public rates;

    /// @notice Pays `amountOut` of `tokenOut` for each `amountIn` of `tokenIn`, pro rata, rounded down.
    function setRate(address tokenIn, address tokenOut, uint256 amountOut, uint256 amountIn) external {
        rates[tokenIn][tokenOut] = Rate(amountOut, amountIn);
    }

    function exactInputSingle(ExactInputSingleParams calldata params) external payable returns (uint256 amountOut) {
        Rate memory rate = rates[params.tokenIn][params.tokenOut];
        amountOut = params.amountIn * rate.amountOut / rate.amountIn;
        require(amountOut >= params.amountOutMinimum, "too little received");
        TestToken(params.tokenIn).transferFrom(msg.sender, address(this), params.amountIn);
        TestToken(params.tokenOut).mint(params.recipient, amountOut);
    }
}
