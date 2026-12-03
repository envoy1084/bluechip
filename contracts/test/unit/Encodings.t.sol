// SPDX-License-Identifier: Apache-2.0
pragma solidity 0.8.38;

import {Test} from "forge-std/Test.sol";
import {SSTORE2} from "solady/utils/SSTORE2.sol";

import {ContractSpec, Contracts} from "../../script/config/Contracts.sol";
import {Catalogs} from "../../src/core/Catalogs.sol";
import {AgentConfig} from "../../src/core/libraries/AgentConfig.sol";
import {Catalog} from "../../src/core/libraries/Catalog.sol";
import {Agents} from "../utils/Agents.sol";
import {Base} from "../utils/Base.sol";
import {AgentConfigHarness} from "../utils/Harnesses.sol";
import {Rules} from "../utils/Rules.sol";
import {TestFeed, TestToken} from "../utils/StandIns.sol";

/// @notice Writes `test/encodings.json`: catalogs and agents' configurations as they're signed (`initData`), the bytes
/// they're packed into, and where they're stored (a catalog by `Catalogs`, a configuration by `AgentConfigs`), from the contracts' own code at their deployed addresses.
/// `packages/chain`'s encoders must give the same bytes for the same inputs, so neither side can drift from the other.
/// @dev Base's tokens and feeds are stand-ins at their addresses, so the decimals the catalog reads are Base's: USDC
/// 6, stocks 8, feeds 8.
contract EncodingsTest is Test {
    /// @dev Base's NVDA, MSTR, AAPL and TSLA feeds.
    address internal constant NVDA_FEED = 0x04689a41629776563E6822F76f2e57D148d28513;
    address internal constant MSTR_FEED = 0xB3cE282CD188b35DA0E38D8Bc7d58e33173D202a;
    address internal constant AAPL_FEED = 0x787f13dEa48Db0897CbCDD985de77809D837F988;
    address internal constant TSLA_FEED = 0xFaf869185383a24F8cb00e27BdA6b63B9905DCb4;
    /// @dev The fee's recipient in the shared catalog: any address but the account's.
    address internal constant TREASURY = 0x000000000000000000000000000000000000Fee5;

    AgentConfigHarness internal harness = new AgentConfigHarness();
    ContractSpec[] internal specs;
    address internal guard;
    address internal agentConfigs;

    function setUp() public {
        // As Base: a catalog records the chain it's published on.
        vm.chainId(8453);
        ContractSpec[] memory all = Contracts.all();
        for (uint256 i; i < all.length; ++i) {
            Contracts.deploy(all[i]);
            specs.push(all[i]);
        }
        agentConfigs = Contracts.addressOf(all[1]);
        guard = Contracts.addressOf(all[3]);
        vm.etch(Base.USDC, address(new TestToken("USDC", 6)).code);
        address[4] memory stocks = [Base.NVDA, Base.MSTR, Base.AAPL, Base.TSLA];
        address[4] memory feeds = [NVDA_FEED, MSTR_FEED, AAPL_FEED, TSLA_FEED];
        for (uint256 i; i < 4; ++i) {
            vm.etch(stocks[i], address(new TestToken("STOCK", 8)).code);
            vm.etch(feeds[i], address(new TestFeed()).code);
            vm.store(feeds[i], 0, bytes32(uint256(8)));
        }
    }

    function test_writesTheSharedEncodings() public {
        Catalog.Init memory catalogInit = catalog();
        bytes memory catalogData = abi.encode(catalogInit);
        address published = Catalogs(Contracts.addressOf(specs[0])).publish(catalogData);

        string memory catalogs = "catalogs";
        string memory catalogsJson = _case(catalogs, "momentum", catalogData, _stored(published), published);

        string memory agents = "agents";
        _agent(agents, "momentum", Agents.momentum(published, rules(), Base.SESSION_HOOK));
        string memory agentsJson = _agent(agents, "everyRule", everyRule(published));

        string memory root = "encodings";
        vm.serializeAddress(root, "guard", guard);
        vm.serializeAddress(root, "agentConfigs", agentConfigs);
        vm.serializeAddress(root, "catalogsAddress", Contracts.addressOf(specs[0]));
        vm.serializeString(root, "catalogs", catalogsJson);
        vm.writeJson(vm.serializeString(root, "agents", agentsJson), "test/encodings.json");
    }

    /// @dev Momentum's catalog over the deployed adapters, on Base's sequencer feed, with the deployed `BpsFee` at
    /// 0.5% to `TREASURY`.
    function catalog() internal view returns (Catalog.Init memory init) {
        Agents.Adapters memory adapters = Agents.Adapters(
            Contracts.addressOf(specs[5]), Contracts.addressOf(specs[6]), Contracts.addressOf(specs[7])
        );
        init = Agents.catalog(adapters, Base.SEQUENCER_UPTIME_FEED, [NVDA_FEED, MSTR_FEED, AAPL_FEED, TSLA_FEED]);
        init.fee = Catalog.Fee(Contracts.addressOf(specs[9]), abi.encode(TREASURY, uint16(50)));
    }

    /// @dev Every standard rule, in the portfolio scope, NVDA, MSTR and AAPL tradable and TSLA held, on lane 0x0102.
    function everyRule(address published) internal view returns (AgentConfig.Init memory init) {
        init = Agents.momentum(published, rules(), Base.SESSION_HOOK);
        init.agent = keccak256("agent: every rule");
        init.lane = 0x0102;
        init.scope = AgentConfig.PORTFOLIO;
        init.tradable = 0x7;
        uint128[] memory floors = new uint128[](4);
        (floors[0], floors[1], floors[2], floors[3]) = (150e18, 300e18, 200e18, 0);
        uint16[] memory targets = new uint16[](4);
        (targets[0], targets[1], targets[2], targets[3]) = (2500, 2500, 2500, 1500);
        uint128[] memory perOperation = new uint128[](4);
        uint128[] memory perDay = new uint128[](4);
        for (uint256 i; i < 4; ++i) {
            (perOperation[i], perDay[i]) = (10e8, 50e8);
        }
        init.ruleSets[0].rules = abi.encodePacked(
            Rules.tradeSize(5e18, 1000e18),
            Rules.fairPrice(100, 50),
            Rules.stockCap(3000),
            Rules.cashReserve(1000),
            Rules.stopLossFloor(floors),
            Rules.rebalance(1000, targets, 500, 200, 10, 100),
            Rules.slippageBudget(40e18, 7 days),
            Rules.unitLimits(perOperation, perDay)
        );
    }

    function rules() internal view returns (address) {
        return Contracts.addressOf(specs[4]);
    }

    function _agent(string memory group, string memory name, AgentConfig.Init memory init)
        internal
        returns (string memory)
    {
        bytes memory initData = abi.encode(init);
        bytes memory packed = harness.pack(initData);
        return _case(group, name, initData, packed, _pointer(packed));
    }

    function _case(string memory group, string memory name, bytes memory initData, bytes memory packed, address pointer)
        internal
        returns (string memory)
    {
        string memory key = string.concat(group, ".", name);
        vm.serializeBytes(key, "initData", initData);
        vm.serializeBytes(key, "packed", packed);
        return vm.serializeString(group, name, vm.serializeAddress(key, "pointer", pointer));
    }

    /// @dev Where `AgentConfigs` stores `packed`.
    function _pointer(bytes memory packed) internal view returns (address) {
        return address(uint160(uint256(uint160(SSTORE2.predictCounterfactualAddress(packed, 0, agentConfigs)))));
    }

    /// @dev The bytes a stored data contract holds.
    function _stored(address pointer) internal view returns (bytes memory) {
        return SSTORE2.read(pointer);
    }
}
