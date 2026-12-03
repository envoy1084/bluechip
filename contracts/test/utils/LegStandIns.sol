// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {ApproveCalls} from "../../src/core/libraries/ApproveCalls.sol";
import {IERC165} from "../../src/interfaces/IERC165.sol";
import {IVenue} from "../../src/interfaces/IVenue.sol";
import {TestToken} from "./StandIns.sol";

/// @notice Permit2's allowance transfer, as much as a venue that pulls through it uses: an owner allows a spender an
/// amount of a token until a time, and the spender transfers within it.
contract TestPermit2 {
    struct Allowed {
        uint160 amount;
        uint48 expiration;
        uint48 nonce;
    }

    mapping(address owner => mapping(address token => mapping(address spender => Allowed))) public allowance;

    function approve(address token, address spender, uint160 amount, uint48 expiration) external {
        Allowed storage allowed = allowance[msg.sender][token][spender];
        (allowed.amount, allowed.expiration) = (amount, expiration);
    }

    function transferFrom(address from, address to, uint160 amount, address token) external {
        Allowed storage allowed = allowance[from][token][msg.sender];
        require(block.timestamp <= allowed.expiration, "expired");
        require(allowed.amount >= amount, "over allowance");
        allowed.amount -= amount;
        TestToken(token).transferFrom(from, to, amount);
    }
}

/// @notice A router that pulls its input through Permit2, as Uniswap's Universal Router does, and pays its output at a
/// rate the test sets; `short` makes it take that much less than asked, as a route that used less would.
contract TestPermitRouter {
    TestPermit2 public immutable PERMIT2;
    mapping(address tokenIn => mapping(address tokenOut => uint256 outPerIn)) public rates;
    uint256 public short;

    constructor(TestPermit2 permit2) {
        PERMIT2 = permit2;
    }

    /// @notice Pays `outPerIn / 1e18` of `tokenOut` for each unit of `tokenIn`.
    function setRate(address tokenIn, address tokenOut, uint256 outPerIn) external {
        rates[tokenIn][tokenOut] = outPerIn;
    }

    function setShort(uint256 value) external {
        short = value;
    }

    /// @dev The recipient before the minimum out: Smart Sessions' fallback action refuses a call whose last 20 bytes are
    /// the account (an ERC-2771 sender, to it).
    function swap(address tokenIn, address tokenOut, uint256 amountIn, address recipient, uint256 minOut) external {
        uint256 taken = amountIn - short;
        uint256 amountOut = taken * rates[tokenIn][tokenOut] / 1e18;
        require(amountOut >= minOut, "too little received");
        // The amounts in these tests fit Permit2's 160 bits.
        // forge-lint: disable-next-line(unsafe-typecast)
        PERMIT2.transferFrom(msg.sender, address(this), uint160(taken), tokenIn);
        TestToken(tokenOut).mint(recipient, amountOut);
    }
}

/// @notice An adapter for `TestPermitRouter`: the shape of a Permit2 venue. Its settings are Permit2's address. The
/// setup allows the router exactly the input on Permit2, after approving Permit2 exactly the input unless the account
/// already allows it (Permit2's users approve it once); it lists Permit2's allowance for the guard to check. A lax one
/// accepts any setup, so tests can show what the guard refuses whatever an adapter accepts, and can be told to refuse
/// every leg, as an adapter answering differently later would.
contract TestPermitVenue is IVenue {
    function supportsInterface(bytes4 interfaceId) external pure returns (bool) {
        return interfaceId == type(IVenue).interfaceId || interfaceId == type(IERC165).interfaceId;
    }

    bytes4 internal constant SWAP = TestPermitRouter.swap.selector;
    bytes4 internal constant PERMIT2_APPROVE = TestPermit2.approve.selector;

    bool public immutable LAX;
    bool public refuses;

    constructor(bool lax) {
        LAX = lax;
    }

    function setRefuses(bool value) external {
        refuses = value;
    }

    function opaque() external pure returns (bool) {
        return false;
    }

    function validateSettings(address, bytes calldata settings) external pure {
        if (settings.length != 20) revert InvalidSettings();
    }

    function read(address target, Call[] calldata setup, bytes calldata data, address account, bytes calldata settings)
        external
        view
        returns (bool ok, Leg memory leg)
    {
        if (refuses || data.length != 4 + 5 * 32 || bytes4(data[:4]) != SWAP) return (false, leg);
        (address tokenIn, address tokenOut, uint256 amountIn, address recipient, uint256 minOut) =
            abi.decode(data[4:], (address, address, uint256, address, uint256));
        if (recipient != account || minOut == 0 || amountIn == 0) return (false, leg);
        if (!LAX && !_isPermit2Setup(setup, tokenIn, target, amountIn, address(bytes20(settings)))) {
            return (false, leg);
        }
        return (true, Leg(tokenIn, tokenOut, amountIn));
    }

    /// @dev Every allowance the setup gives on Permit2, whoever it names.
    function allowances(address, Call[] calldata setup, address account, bytes calldata settings)
        external
        pure
        returns (Allowance[] memory listed)
    {
        address permit2 = address(bytes20(settings));
        listed = new Allowance[](setup.length);
        uint256 count = 0;
        for (uint256 i; i < setup.length; ++i) {
            Call calldata call = setup[i];
            if (call.target != permit2 || call.data.length != 4 + 4 * 32 || bytes4(call.data[:4]) != PERMIT2_APPROVE) {
                continue;
            }
            (address token, address spender,,) = abi.decode(call.data[4:], (address, address, uint160, uint48));
            listed[count++] = Allowance(
                permit2, abi.encodeWithSignature("allowance(address,address,address)", account, token, spender)
            );
        }
        assembly ("memory-safe") {
            mstore(listed, count)
        }
    }

    function _isPermit2Setup(Call[] calldata setup, address token, address router, uint256 amount, address permit2)
        private
        pure
        returns (bool)
    {
        if (setup.length == 0 || setup.length > 2) return false;
        if (setup.length == 2 && !ApproveCalls.isExact(setup[0], token, permit2, amount)) return false;

        Call calldata permit = setup[setup.length - 1];
        if (permit.target != permit2 || permit.data.length != 4 + 4 * 32 || bytes4(permit.data[:4]) != PERMIT2_APPROVE)
        {
            return false;
        }
        (address permitToken, address spender, uint160 allowed,) =
            abi.decode(permit.data[4:], (address, address, uint160, uint48));
        return permitToken == token && spender == router && allowed == amount;
    }
}

/// @notice A vault whose shares are redeemed by their holder for cash, at a rate the test sets: a trade that takes no
/// approval, since the vault burns the caller's own shares.
contract TestVault is TestToken {
    TestToken public immutable CASH;
    uint256 public cashPerShare;

    constructor(TestToken cash) TestToken("VAULT", 8) {
        CASH = cash;
    }

    /// @notice Pays `value / 1e8` cash per share.
    function setCashPerShare(uint256 value) external {
        cashPerShare = value;
    }

    function redeem(uint256 shares, address recipient, uint256 minOut) external {
        uint256 amountOut = shares * cashPerShare / 1e8;
        require(amountOut >= minOut, "too little received");
        _burn(msg.sender, shares);
        CASH.mint(recipient, amountOut);
    }
}

/// @notice An adapter for `TestVault`: no setup, the vault's shares (its target) in, its cash out.
contract TestVaultVenue is IVenue {
    function supportsInterface(bytes4 interfaceId) external pure returns (bool) {
        return interfaceId == type(IVenue).interfaceId || interfaceId == type(IERC165).interfaceId;
    }

    function opaque() external pure returns (bool) {
        return false;
    }

    function validateSettings(address, bytes calldata settings) external pure {
        if (settings.length != 0) revert InvalidSettings();
    }

    function read(address target, Call[] calldata setup, bytes calldata data, address account, bytes calldata)
        external
        view
        returns (bool ok, Leg memory leg)
    {
        if (setup.length != 0 || data.length != 4 + 3 * 32 || bytes4(data[:4]) != TestVault.redeem.selector) {
            return (false, leg);
        }
        (uint256 shares, address recipient, uint256 minOut) = abi.decode(data[4:], (uint256, address, uint256));
        if (recipient != account || minOut == 0 || shares == 0) return (false, leg);
        return (true, Leg(target, address(TestVault(target).CASH()), shares));
    }

    function allowances(address, Call[] calldata, address, bytes calldata) external pure returns (Allowance[] memory) {
        return new Allowance[](0);
    }
}
