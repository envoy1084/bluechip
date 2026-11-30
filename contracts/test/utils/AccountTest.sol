// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {Test} from "forge-std/Test.sol";
import {ERC4337} from "solady/accounts/ERC4337.sol";
import {ECDSA} from "solady/utils/ECDSA.sol";

import {UserOpCalls} from "namera/policies/lib/UserOpCalls.sol";
import {
    ActionData,
    FALLBACK_TARGET_FLAG,
    FALLBACK_TARGET_SELECTOR_FLAG,
    PermissionId,
    PolicyData,
    Session,
    SmartSessionMode
} from "namera/smart-sessions/DataTypes.sol";
import {ISmartSession} from "namera/smart-sessions/ISmartSession.sol";
import {ISessionValidator} from "namera/smart-sessions/interfaces/ISessionValidator.sol";

import {TradePolicy} from "../../src/TradePolicy.sol";
import {TradeConfig} from "../../src/lib/TradeConfig.sol";
import {Agents} from "./Agents.sol";
import {Base} from "./Base.sol";
import {BytecodeFixtures} from "./BytecodeFixtures.sol";
import {IEntryPoint, IKernel, IKernelFactory} from "./IEntryPoint.sol";
import {TradeCalls} from "./TradeCalls.sol";

/// @notice A real Kernel 3.3 account on the real EntryPoint v0.7 with Namera's Smart Sessions installed, the code Base
/// runs (`BytecodeFixtures` offline; on a fork the chain itself, with what it doesn't have yet from the fixtures), and
/// an agent's session whose user operation policy
/// is `TradePolicy` and whose calls pass `AllowPolicy`, as `packages/chain` compiles bluechip's sessions.
abstract contract AccountTest is Test {
    uint256 internal constant MODULE_TYPE_VALIDATOR = 1;
    bytes4 internal constant EXECUTE = 0xe9ae5c53;
    /// @dev Kernel runs an operation through `executeUserOp` when its validation has a hook, and checks the selector of
    /// the call inside it against the validator's.
    bytes4 internal constant EXECUTE_USER_OP = 0x8dd7712f;

    IEntryPoint internal entryPoint = IEntryPoint(Base.ENTRY_POINT);
    ISmartSession internal smartSession = ISmartSession(Base.SMART_SESSION);
    TradePolicy internal policy;

    address internal owner;
    address internal agent;
    uint256 internal agentKey;
    address internal account;

    /// @dev Deploys `TradePolicy` and the account, its owner Kernel's ECDSA validator, Smart Sessions installed for
    /// `execute`. The account stack must already be at its addresses.
    function setUpAccount() internal {
        BytecodeFixtures.installMissing();
        policy = new TradePolicy(Base.USDC);
        owner = makeAddr("owner");
        (agent, agentKey) = makeAddrAndKey("agent");
        account = createAccount(owner);
        vm.deal(account, 10 ether);
    }

    /// @dev As `setUpAccount`, with `SessionHook` bound to Smart Sessions' validation, so the account runs a session's
    /// execution policies around its operations.
    function setUpGuardedAccount() internal {
        BytecodeFixtures.installMissing();
        policy = new TradePolicy(Base.USDC);
        owner = makeAddr("owner");
        (agent, agentKey) = makeAddrAndKey("agent");
        account = createAccount(
            owner, Base.SESSION_HOOK, abi.encodePacked(bytes1(0xff), abi.encode(address(smartSession))), EXECUTE
        );
        vm.deal(account, 10 ether);
    }

    function createAccount(address accountOwner) internal returns (address) {
        return createAccount(accountOwner, address(1), "", EXECUTE);
    }

    /// @dev Smart Sessions as a validator allowed to validate `selector`, with `hook` (`address(1)` for none) installed
    /// with `hookData` (Kernel's flag byte, then the hook's install data).
    function createAccount(address accountOwner, address hook, bytes memory hookData, bytes4 selector)
        internal
        returns (address)
    {
        bytes memory installData = abi.encodePacked(hook, abi.encode(bytes(""), hookData, abi.encodePacked(selector)));
        bytes[] memory initConfig = new bytes[](1);
        initConfig[0] =
            abi.encodeCall(IKernel.installModule, (MODULE_TYPE_VALIDATOR, address(smartSession), installData));
        bytes memory initData = abi.encodeCall(
            IKernel.initialize,
            (
                bytes21(abi.encodePacked(uint8(1), Base.KERNEL_ECDSA_VALIDATOR)),
                address(0),
                abi.encodePacked(accountOwner),
                "",
                initConfig
            )
        );
        return IKernelFactory(Base.KERNEL_FACTORY).createAccount(initData, bytes32(0));
    }

    /// @notice The agent's session: its key signs, `TradePolicy` checks every operation with `init`, calls pass. No
    /// ERC-1271 signing policies and no validity window: the memory struct's empty defaults.
    function agentSession(TradeConfig.Init memory init, bytes32 salt) internal view returns (Session memory session) {
        session.sessionValidator = ISessionValidator(Base.ECDSA_SESSION_VALIDATOR);
        // rc.1's packed signers: `uint8 threshold ‖ signer (20 bytes) × n`.
        session.sessionValidatorInitData = abi.encodePacked(uint8(1), agent);
        session.salt = salt;
        session.userOpPolicies = new PolicyData[](1);
        session.userOpPolicies[0] = PolicyData(address(policy), Agents.encode(init));
        session.actions = new ActionData[](1);
        session.actions[0] = ActionData(FALLBACK_TARGET_SELECTOR_FLAG, FALLBACK_TARGET_FLAG, allowAll());
    }

    /// @notice Enables `session` as the owner does: Smart Sessions' `enableSessions`, called by the account.
    function enable(Session memory session) internal returns (PermissionId permissionId) {
        Session[] memory sessions = new Session[](1);
        sessions[0] = session;
        vm.prank(account);
        return smartSession.enableSessions(sessions)[0];
    }

    /// @notice An operation of the agent's session making `calls` and stating `time`, signed by the agent's key, on the
    /// Smart Sessions lane 0.
    function agentOp(PermissionId permissionId, UserOpCalls.Call[] memory calls, uint256 time)
        internal
        view
        returns (ERC4337.PackedUserOperation memory)
    {
        return agentOp(permissionId, TradeCalls.execute(calls, time));
    }

    /// @notice As `agentOp`, run through `executeUserOp` and tagged for `SessionHook` with the session, as
    /// `packages/chain` sends a guarded agent's operations.
    function guardedOp(PermissionId permissionId, UserOpCalls.Call[] memory calls, uint256 time)
        internal
        view
        returns (ERC4337.PackedUserOperation memory)
    {
        bytes memory tag = abi.encodePacked(PermissionId.unwrap(permissionId), keccak256("namera.session-hook.tag"));
        return agentOp(permissionId, abi.encodePacked(EXECUTE_USER_OP, TradeCalls.execute(calls, time), tag));
    }

    function agentOp(PermissionId permissionId, bytes memory callData)
        internal
        view
        returns (ERC4337.PackedUserOperation memory op)
    {
        uint192 key = uint192(bytes24(abi.encodePacked(bytes1(0), bytes1(0x01), address(smartSession), bytes2(0))));
        op.sender = account;
        op.nonce = entryPoint.getNonce(account, key);
        op.callData = callData;
        op.accountGasLimits = bytes32((uint256(2_000_000) << 128) | 2_000_000);
        op.preVerificationGas = 100_000;
        op.gasFees = bytes32((uint256(1 gwei) << 128) | 1 gwei);
        bytes32 hash = entryPoint.getUserOpHash(op);
        (uint8 v, bytes32 r, bytes32 s) =
            vm.sign(agentKey, ECDSA.toEthSignedMessageHash(keccak256(abi.encode(hash, permissionId))));
        op.signature = abi.encodePacked(SmartSessionMode.USE, permissionId, r, s, v);
    }

    function handle(ERC4337.PackedUserOperation memory op) internal {
        ERC4337.PackedUserOperation[] memory ops = new ERC4337.PackedUserOperation[](1);
        ops[0] = op;
        entryPoint.handleOps(ops, payable(makeAddr("bundler")));
    }

    function allowAll() private pure returns (PolicyData[] memory policies) {
        policies = new PolicyData[](1);
        policies[0] = PolicyData(Base.ALLOW_POLICY, "");
    }
}
