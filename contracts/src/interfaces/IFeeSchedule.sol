// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {IERC165} from "./IERC165.sol";
import {Outcome} from "./types/Outcome.sol";

/// @notice bluechip's fee on an agent's trades: who is paid and the most one operation may pay. A catalog lists at
/// most one schedule with its settings; an agent's operation may then end with one call paying the fee in the
/// catalog's cash (`cash.transfer(recipient, amount)`). Immutable and without an owner. `TradeGuard` reads `recipient`
/// once, when the catalog is published, and `maxFee` after the calls of an operation that pays a fee; whatever a
/// schedule answers, the guard never lets a fee pass `TradeGuard.MAX_FEE_BPS` of what the operation traded.
interface IFeeSchedule is IERC165 {
    /// @notice Where the fee goes under `settings`: never zero for settings a catalog may list.
    function recipient(bytes calldata settings) external view returns (address);

    /// @notice The most an operation with `outcome` may pay under `settings`, in the cash token's raw units. `outcome`
    /// is what the rules judge: cash with the fee added back.
    function maxFee(Outcome calldata outcome, bytes calldata settings) external view returns (uint256);
}
