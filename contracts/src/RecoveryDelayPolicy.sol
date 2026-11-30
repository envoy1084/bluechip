// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {IActionPolicy} from "namera/policies/interfaces/IPolicy.sol";
import {PolicyBase, VALIDATION_FAILED} from "namera/policies/lib/PolicyBase.sol";

/// @title RecoveryDelayPolicy
/// @notice bluechip's account recovery delay. A recovery key's session may change the account's owners only with a
/// call the account asked for, by its hash, at least 48 hours before, and that nobody cancelled since. During the wait
/// the account (any owner, or a key allowed to cancel) can cancel the request.
/// @dev An action policy (empty init data: the delay is the same for every account) on each owner change the recovery
/// session may make.
/// Validation can't read the clock (ERC-7562), so `checkAction` returns the request's due time as ERC-4337
/// `validAfter`, and the end of its window as `validUntil`: the EntryPoint refuses the operation outside them. Each
/// request is consumed when an operation uses it, so a recovery can't be replayed later. Requests are keyed
/// `callHash => account`, associated with the account, and only `MULTIPLEXER` (Smart Sessions, validating the
/// account's own operation) may consume one: anyone can configure a policy under their own name, so a configuration
/// alone proves nothing about who is asking.
// slither-disable-next-line missing-inheritance
contract RecoveryDelayPolicy is PolicyBase, IActionPolicy {
    /// @notice How long a recovery waits between its request and its owner changes.
    uint256 public constant DELAY = 48 hours;

    /// @notice How long a due request stays usable: a request older than this can't change the owners, so one left
    /// behind (by a key since removed, or a recovery abandoned) doesn't wait in place for a later key.
    uint256 public constant WINDOW = 14 days;

    /// @dev ERC-4337 validation data keeps `validAfter` in its top 48 bits and `validUntil` in the 48 below them.
    uint256 private constant VALID_AFTER_SHIFT = 208;
    uint256 private constant VALID_UNTIL_SHIFT = 160;

    /// @notice The only caller that may consume a request: Smart Sessions, which calls `checkAction` while it validates
    /// the account's operation.
    address public immutable MULTIPLEXER;

    mapping(bytes32 callHash => mapping(address account => uint256 requestedAt)) internal $requests;

    event RecoveryRequested(address indexed account, bytes32 indexed callHash);
    event RecoveryCancelled(address indexed account, bytes32 indexed callHash);
    event RecoveryUsed(address indexed account, bytes32 indexed callHash);

    /// @notice The session configured the policy with data it doesn't take: the delay isn't configurable.
    error UnexpectedConfiguration();

    /// @notice The policy was built with no multiplexer: no request could ever be used.
    error NoMultiplexer();

    constructor(address multiplexer) {
        if (multiplexer == address(0)) revert NoMultiplexer();
        MULTIPLEXER = multiplexer;
    }

    /// @notice Asks for the calls `callHashes` (`callHash(target, data)`) on behalf of the calling account; each may be
    /// made once its delay has passed. Asking again starts the wait again.
    function request(bytes32[] calldata callHashes) external {
        uint256 length = callHashes.length;
        for (uint256 i = 0; i < length; ++i) {
            $requests[callHashes[i]][msg.sender] = block.timestamp;
            emit RecoveryRequested(msg.sender, callHashes[i]);
        }
    }

    /// @notice Cancels the calling account's requests for `callHashes`, skipping any it doesn't have: several devices,
    /// Telegram and retried workflows may cancel one recovery, and each must succeed.
    function cancel(bytes32[] calldata callHashes) external {
        uint256 length = callHashes.length;
        for (uint256 i = 0; i < length; ++i) {
            if ($requests[callHashes[i]][msg.sender] == 0) continue;
            delete $requests[callHashes[i]][msg.sender];
            emit RecoveryCancelled(msg.sender, callHashes[i]);
        }
    }

    /// @notice When `account` asked for the call `hash`, or 0 when it has no such request.
    function requestedAt(address account, bytes32 hash) external view returns (uint256) {
        return $requests[hash][account];
    }

    /// @notice The hash a request names a call by: its target and calldata.
    function callHash(address target, bytes calldata data) public pure returns (bytes32) {
        return keccak256(abi.encode(target, data));
    }

    /// @inheritdoc IActionPolicy
    function checkAction(bytes32 id, address account, address target, uint256 value, bytes calldata data)
        external
        returns (uint256)
    {
        // Another caller's configuration names it, not the account: it may not spend the account's requests.
        if (msg.sender != MULTIPLEXER) return VALIDATION_FAILED;
        // Reverts for a session that never configured the policy.
        _config(id, account);
        if (value != 0) return VALIDATION_FAILED;

        bytes32 hash = callHash(target, data);
        uint256 requestedTime = $requests[hash][account];
        if (requestedTime == 0) return VALIDATION_FAILED;

        delete $requests[hash][account];
        // No external call precedes this: the lint reads the internal `callHash` call as one.
        // forge-lint: disable-next-line(reentrancy-events)
        emit RecoveryUsed(account, hash);
        uint256 dueAt = requestedTime + DELAY;
        return (dueAt << VALID_AFTER_SHIFT) | ((dueAt + WINDOW) << VALID_UNTIL_SHIFT);
    }

    function _supportsKind(bytes4 interfaceId) internal pure override returns (bool) {
        return interfaceId == type(IActionPolicy).interfaceId;
    }

    function _pack(bytes calldata initData) internal pure override returns (bytes memory) {
        if (initData.length != 0) revert UnexpectedConfiguration();
        return "";
    }
}
