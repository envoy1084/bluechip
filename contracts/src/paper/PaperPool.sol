// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {ERC20} from "solady/tokens/ERC20.sol";
import {FixedPointMathLib} from "solady/utils/FixedPointMathLib.sol";
import {SafeTransferLib} from "solady/utils/SafeTransferLib.sol";

import {MintableToken} from "./MintableToken.sol";

interface IPaperFeed {
    function latestRoundData() external view returns (uint80, int256, uint256, uint256, uint80);
}

/// @title PaperPool
/// @notice A paper market of two tokens, read like an Aerodrome Slipstream pool (`fee`, `token0`, `token1`,
/// `tickSpacing`, `slot0`, `Swap`): a stock against Test USDC, Test WETH or Test cbBTC, or USDC against WETH or cbBTC.
/// It fills at one token's feed over the other's (USDC, without a feed, is $1) less its fee and its size impact, from
/// its own inventory, minting to itself what it's short of, so every fill is a `Transfer` from the pool as on Base.
/// @dev Paid like a Uniswap V2 pair: the input is transferred to the pool, then `swap` pays out against what arrived
/// beyond the pool's reserves, so a path's pools pay each other directly.
contract PaperPool {
    /// @notice How a fill's size moves its price: `bpsPer10kUsd` basis points per $10,000 traded, and past
    /// `rangeUsdc` (USDC units; 0 for none) the rest fills at half price, as a Slipstream pool out of range does.
    struct Depth {
        uint16 bpsPer10kUsd;
        uint64 rangeUsdc;
    }

    /// @notice A fee's denominator: fees are in millionths (pips), as Slipstream's.
    uint256 public constant PIPS = 1_000_000;
    /// @notice The most the slope takes off a fill: 10%.
    uint256 public constant MAX_IMPACT_BPS = 1000;
    /// @notice The oldest price it fills at: longer than any market close (a long weekend), as Base's pools trade
    /// through them.
    uint256 public constant MAX_PRICE_AGE = 5 days;

    /// @dev A feed's answer for $1: feeds have 8 decimals.
    uint256 internal constant ONE_DOLLAR = 1e8;
    uint256 internal constant BPS = 10_000;
    /// @dev ln(1.0001) at 18 decimals: a tick's width.
    int256 internal constant LN_TICK = 99_995_000_333_308;

    address internal immutable FACTORY;
    address internal immutable TOKEN0;
    address internal immutable TOKEN1;
    address internal immutable FEED0;
    address internal immutable FEED1;
    uint256 internal immutable UNIT0;
    uint256 internal immutable UNIT1;
    int24 internal immutable TICK_SPACING;
    uint24 internal immutable FEE;
    uint256 internal immutable BPS_PER_10K_USD;
    uint256 internal immutable RANGE_USDC;

    uint256 internal _reserve0;
    uint256 internal _reserve1;

    /// @notice Slipstream's `Swap`: the pool's deltas (positive in, negative out) and its price after.
    event Swap(
        address indexed sender,
        address indexed recipient,
        int256 amount0,
        int256 amount1,
        uint160 sqrtPriceX96,
        uint128 liquidity,
        int24 tick
    );

    /// @notice The token isn't one of the pool's two.
    error UnknownToken();
    /// @notice A feed's answer isn't above zero.
    error InvalidPrice();
    /// @notice A feed hasn't been written for longer than `MAX_PRICE_AGE`.
    error StalePrice();
    /// @notice Nothing arrived to swap, or it buys nothing.
    error NothingToSwap();

    /// @dev Created only by `PaperFactory`, which checks its arguments and orders the tokens. A feed of zero prices its
    /// token at $1 (USDC).
    // forge-lint: disable-start(missing-zero-check)
    constructor(
        address token0_,
        address feed0,
        address token1_,
        address feed1,
        int24 tickSpacing_,
        uint24 fee_,
        Depth memory depth_
    ) {
        FACTORY = msg.sender;
        TOKEN0 = token0_;
        TOKEN1 = token1_;
        FEED0 = feed0;
        FEED1 = feed1;
        UNIT0 = 10 ** ERC20(token0_).decimals();
        UNIT1 = 10 ** ERC20(token1_).decimals();
        TICK_SPACING = tickSpacing_;
        FEE = fee_;
        BPS_PER_10K_USD = depth_.bpsPer10kUsd;
        RANGE_USDC = depth_.rangeUsdc;
    }
    // forge-lint: disable-end(missing-zero-check)

    function factory() external view returns (address) {
        return FACTORY;
    }

    function token0() external view returns (address) {
        return TOKEN0;
    }

    function token1() external view returns (address) {
        return TOKEN1;
    }

    function tickSpacing() external view returns (int24) {
        return TICK_SPACING;
    }

    /// @notice The share of the input the pool keeps, in pips.
    function fee() external view returns (uint24) {
        return FEE;
    }

    /// @notice The feeds it prices from, token0's and token1's (zero is $1).
    function feeds() external view returns (address, address) {
        return (FEED0, FEED1);
    }

    /// @notice How a fill's size moves its price.
    function depth() external view returns (Depth memory) {
        // Both were set from a `Depth`'s fields.
        // forge-lint: disable-next-line(unsafe-typecast)
        return Depth(uint16(BPS_PER_10K_USD), uint64(RANGE_USDC));
    }

    /// @notice Slipstream's `slot0`: the feeds' price as a Q64.96 square root of token1 per token0, and its tick.
    function slot0()
        external
        view
        returns (
            uint160 sqrtPriceX96,
            int24 tick,
            uint16 observationIndex,
            uint16 observationCardinality,
            uint16 observationCardinalityNext,
            bool unlocked
        )
    {
        (sqrtPriceX96, tick) = _sqrtPriceAndTick();
        return (sqrtPriceX96, tick, 0, 1, 1, true);
    }

    /// @notice Each token's price in dollars at the feeds' 8 decimals; fails on a zero or stale answer.
    function prices() public view returns (uint256 price0, uint256 price1) {
        return (_price(FEED0), _price(FEED1));
    }

    /// @notice What `amountIn` of `tokenIn` buys now: at the feeds' price, less the fee, less the size impact.
    function quote(address tokenIn, uint256 amountIn) public view returns (uint256 amountOut) {
        (uint256 price0, uint256 price1) = prices();
        if (tokenIn != TOKEN0 && tokenIn != TOKEN1) revert UnknownToken();
        (uint256 priceIn, uint256 unitIn, uint256 priceOut, uint256 unitOut) =
            tokenIn == TOKEN0 ? (price0, UNIT0, price1, UNIT1) : (price1, UNIT1, price0, UNIT0);

        // What the input is worth, in USDC units (6 decimals), and what it buys at the feeds' price.
        uint256 usdc = FixedPointMathLib.fullMulDiv(amountIn, priceIn * 1e6, unitIn * ONE_DOLLAR);
        uint256 gross = FixedPointMathLib.fullMulDiv(amountIn, priceIn * unitOut, priceOut * unitIn);

        // Out of range, the rest is worth half.
        if (RANGE_USDC != 0 && usdc > RANGE_USDC) {
            gross -= FixedPointMathLib.fullMulDiv(gross, usdc - RANGE_USDC, 2 * usdc);
        }
        // The slope is in whole basis points, by design.
        // forge-lint: disable-next-line(divide-before-multiply)
        uint256 impact = FixedPointMathLib.min(usdc * BPS_PER_10K_USD / 10_000e6, MAX_IMPACT_BPS);
        return FixedPointMathLib.fullMulDiv(gross, (PIPS - FEE) * (BPS - impact), PIPS * BPS);
    }

    /// @notice Swaps what arrived of `tokenIn` beyond the reserves for the other token, paid to `recipient`.
    function swap(address recipient, address tokenIn) external returns (uint256 amountOut) {
        if (tokenIn != TOKEN0 && tokenIn != TOKEN1) revert UnknownToken();
        bool zeroIn = tokenIn == TOKEN0;
        address tokenOut = zeroIn ? TOKEN1 : TOKEN0;

        uint256 amountIn = SafeTransferLib.balanceOf(tokenIn, address(this)) - (zeroIn ? _reserve0 : _reserve1);
        if (amountIn == 0) revert NothingToSwap();
        amountOut = quote(tokenIn, amountIn);
        if (amountOut == 0) revert NothingToSwap();

        // Both tokens are paper's own ERC-20s, with no hooks to reenter through.
        uint256 held = SafeTransferLib.balanceOf(tokenOut, address(this));
        // forge-lint: disable-next-line(reentrancy-no-eth)
        if (held < amountOut) MintableToken(tokenOut).mint(address(this), amountOut - held);
        SafeTransferLib.safeTransfer(tokenOut, recipient, amountOut);

        _reserve0 = SafeTransferLib.balanceOf(TOKEN0, address(this));
        _reserve1 = SafeTransferLib.balanceOf(TOKEN1, address(this));

        (uint160 sqrtPriceX96, int24 tick) = _sqrtPriceAndTick();
        // Amounts fit in int256: paper tokens' supplies are far below 2^255.
        // forge-lint: disable-next-line(unsafe-typecast)
        (int256 delta0, int256 delta1) = (int256(amountIn), -int256(amountOut));
        if (!zeroIn) (delta0, delta1) = (delta1, delta0);
        // forge-lint: disable-next-line(reentrancy-events)
        emit Swap(msg.sender, recipient, delta0, delta1, sqrtPriceX96, 0, tick);
    }

    function _price(address feed) internal view returns (uint256) {
        if (feed == address(0)) return ONE_DOLLAR;
        // forge-lint: disable-next-line(unused-return)
        (, int256 answer,, uint256 updatedAt,) = IPaperFeed(feed).latestRoundData();
        if (answer <= 0) revert InvalidPrice();
        // forge-lint: disable-next-line(block-timestamp)
        if (block.timestamp - updatedAt > MAX_PRICE_AGE) revert StalePrice();
        // Above zero, checked above.
        // forge-lint: disable-next-line(unsafe-typecast)
        return uint256(answer);
    }

    /// @dev Token1 per token0 in raw units, `price0 × unit1 / (price1 × unit0)`, as Slipstream's Q64.96 square root and
    /// its tick (rounded down, as Slipstream's are).
    function _sqrtPriceAndTick() internal view returns (uint160 sqrtPriceX96, int24 tick) {
        (uint256 price0, uint256 price1) = prices();
        uint256 numerator = price0 * UNIT1;
        uint256 denominator = price1 * UNIT0;

        // Under 2^160 for any pair of paper prices and decimals.
        // forge-lint: disable-next-line(unsafe-typecast)
        sqrtPriceX96 = uint160(FixedPointMathLib.sqrt(FixedPointMathLib.fullMulDiv(numerator, 1 << 192, denominator)));

        // forge-lint: disable-next-line(unsafe-typecast)
        int256 ln = FixedPointMathLib.lnWad(int256(FixedPointMathLib.fullMulDiv(numerator, 1e18, denominator)));
        int256 ticks = ln / LN_TICK;
        // Solidity's division rounds toward zero.
        if (ln % LN_TICK < 0) --ticks;
        // Within Slipstream's ±887,272 ticks for any such price.
        // forge-lint: disable-next-line(unsafe-typecast)
        tick = int24(ticks);
    }
}
