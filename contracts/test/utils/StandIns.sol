// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {ERC20} from "solady/tokens/ERC20.sol";

import {IERC165} from "../../src/interfaces/IERC165.sol";
import {IFeeSchedule} from "../../src/interfaces/IFeeSchedule.sol";
import {IPriceSource} from "../../src/interfaces/IPriceSource.sol";
import {IRuleSet} from "../../src/interfaces/IRuleSet.sol";
import {IVenue} from "../../src/interfaces/IVenue.sol";
import {Outcome} from "../../src/interfaces/types/Outcome.sol";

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
    uint8 public decimals = 8;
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

    function setDecimals(uint8 value) external {
        decimals = value;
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

/// @notice A price source whose quotes a test sets, or posts through `update` as a pull oracle's report would
/// (`abi.encode(token, usd, updatedAt)`), and which can refuse to be read.
contract TestPriceSource is IPriceSource {
    function supportsInterface(bytes4 interfaceId) external pure returns (bool) {
        return interfaceId == type(IPriceSource).interfaceId || interfaceId == type(IERC165).interfaceId;
    }

    struct Quote {
        uint256 usd;
        uint256 updatedAt;
        bool open;
    }

    mapping(address token => Quote) public quotes;
    uint256 public updates;
    bool public unreadable;

    function set(address token, uint256 usd, uint256 updatedAt, bool open) external {
        quotes[token] = Quote(usd, updatedAt, open);
    }

    function setUnreadable(bool value) external {
        unreadable = value;
    }

    function price(address token) external view returns (uint256, uint256, bool) {
        require(!unreadable, "unreadable");
        Quote memory quote = quotes[token];
        return (quote.usd, quote.updatedAt, quote.open);
    }

    function update(bytes calldata report) external {
        (address token, uint256 usd, uint256 updatedAt) = abi.decode(report, (address, uint256, uint256));
        quotes[token] = Quote(usd, updatedAt, true);
        ++updates;
    }
}

/// @notice A venue adapter that accepts any settings and reverts on every call it reads: what a broken adapter does.
contract RevertingVenue is IVenue {
    function supportsInterface(bytes4 interfaceId) external pure returns (bool) {
        return interfaceId == type(IVenue).interfaceId || interfaceId == type(IERC165).interfaceId;
    }

    function opaque() external pure returns (bool) {
        return false;
    }

    function validateSettings(address, bytes calldata) external pure {}

    function read(address, Call[] calldata, bytes calldata, address, bytes calldata)
        external
        pure
        returns (bool, Leg memory)
    {
        revert("broken");
    }

    function allowances(address, Call[] calldata, address, bytes calldata) external pure returns (Allowance[] memory) {
        revert("broken");
    }
}

/// @notice A fee schedule answering what a test sets, whatever the settings: a hostile one allows any fee, a broken one
/// names no recipient.
contract TestFeeSchedule is IFeeSchedule {
    function supportsInterface(bytes4 interfaceId) external pure returns (bool) {
        return interfaceId == type(IFeeSchedule).interfaceId || interfaceId == type(IERC165).interfaceId;
    }

    address internal _recipient;
    uint256 internal _maxFee;

    constructor(address recipient_, uint256 maxFee_) {
        (_recipient, _maxFee) = (recipient_, maxFee_);
    }

    function recipient(bytes calldata) external view returns (address) {
        return _recipient;
    }

    function maxFee(Outcome calldata, bytes calldata) external view returns (uint256) {
        return _maxFee;
    }
}

/// @notice A rule set that judges nothing and records the last outcome it was handed (its cash, and all of it encoded),
/// so a test can compare what the rules saw with what the account holds.
contract TestOutcomeRecorder is IRuleSet {
    function supportsInterface(bytes4 interfaceId) external pure returns (bool) {
        return interfaceId == type(IRuleSet).interfaceId || interfaceId == type(IERC165).interfaceId;
    }

    uint256 public cashBefore;
    uint256 public cashAfter;
    bytes public encoded;

    function validate(bytes calldata, AssetInfo[] calldata, uint8) external pure returns (uint256, uint256) {
        return (0, 0);
    }

    function check(bytes32, address, bytes calldata, Outcome calldata outcome) external {
        (cashBefore, cashAfter) = (outcome.cashBefore, outcome.cashAfter);
        encoded = abi.encode(outcome);
    }

    function carry(bytes32, address, bytes calldata, address, address, bytes32, address[] calldata) external {}
}
