// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {Fees} from "../core/libraries/Fees.sol";
import {TradeMath} from "../core/libraries/TradeMath.sol";
import {IERC165} from "../interfaces/IERC165.sol";
import {IFeeSchedule} from "../interfaces/IFeeSchedule.sol";
import {Outcome} from "../interfaces/types/Outcome.sol";

/// @title BpsFee
/// @notice A fee of at most a fixed share of each operation: `maxBps` basis points of what it traded (the cash a buy
/// spends or a sale brings, the value a switch sells), paid to one recipient. Settings: `abi.encode(address recipient,
/// uint16 maxBps)`, with a recipient and at most `Fees.MAX_BPS`. Keeps no state and has no owner.
contract BpsFee is IFeeSchedule {
    /// @inheritdoc IERC165
    function supportsInterface(bytes4 interfaceId) external pure returns (bool) {
        return interfaceId == type(IFeeSchedule).interfaceId || interfaceId == type(IERC165).interfaceId;
    }

    /// @notice Settings this schedule doesn't read: not two words, no recipient, or a maximum over `Fees.MAX_BPS`.
    error InvalidSettings();

    /// @inheritdoc IFeeSchedule
    function recipient(bytes calldata settings) external pure returns (address to) {
        (to,) = _decode(settings);
    }

    /// @inheritdoc IFeeSchedule
    function maxFee(Outcome calldata outcome, bytes calldata settings) external pure returns (uint256) {
        (, uint256 maxBps) = _decode(settings);
        return Fees.tradedCash(outcome) * maxBps / TradeMath.BPS;
    }

    function _decode(bytes calldata settings) private pure returns (address to, uint256 maxBps) {
        if (settings.length != 64) revert InvalidSettings();
        (to, maxBps) = abi.decode(settings, (address, uint16));
        if (to == address(0) || maxBps > Fees.MAX_BPS) revert InvalidSettings();
    }
}
