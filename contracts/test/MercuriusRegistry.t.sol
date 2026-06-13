// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test, console} from "forge-std/Test.sol";
import {MercuriusRegistry} from "../src/MercuriusRegistry.sol";

contract MercuriusRegistryTest is Test {
    MercuriusRegistry public registry;

    address public owner = address(this);
    address public agentAddr = address(0xA9E);
    address public provider1 = address(0xB1);
    address public provider2 = address(0xB2);
    address public rater1 = address(0xC1);
    address public rater2 = address(0xC2);

    bytes32 public nameHash1 = keccak256("ProviderOne");
    bytes32 public nameHash2 = keccak256("ProviderTwo");
    bytes32 public endpointHash1 = keccak256("https://api.provider1.com");
    bytes32 public endpointHash2 = keccak256("https://api.provider2.com");

    function setUp() public {
        registry = new MercuriusRegistry(agentAddr);
    }

    // ──────────────────── Constructor & Access ────────────────────

    function test_constructor_setsAgent() public view {
        assertEq(registry.agent(), agentAddr);
    }

    function test_constructor_setsOwner() public view {
        assertEq(registry.owner(), owner);
    }

    function test_setAgent_byOwner_succeeds() public {
        address newAgent = address(0xD1);
        registry.setAgent(newAgent);
        assertEq(registry.agent(), newAgent);
    }

    function test_setAgent_byNonOwner_reverts() public {
        vm.prank(address(0xDEAD));
        vm.expectRevert(abi.encodeWithSignature("OwnableUnauthorizedAccount(address)", address(0xDEAD)));
        registry.setAgent(address(0xD1));
    }

    // ──────────────────── registerService ─────────────────────────

    function test_registerService_happyPath() public {
        vm.prank(provider1);
        bytes32 sid = registry.registerService(nameHash1, endpointHash1, 0, 1e6, true);

        MercuriusRegistry.Service memory svc = registry.getService(sid);
        assertEq(svc.provider, provider1);
        assertEq(svc.providerNameHash, nameHash1);
        assertEq(svc.endpointHash, endpointHash1);
        assertEq(svc.pricingModel, 0);
        assertEq(svc.priceUsd6, 1e6);
        assertTrue(svc.x402Supported);
        assertEq(svc.totalCalls, 0);
    }

    function test_registerService_emitsEvent() public {
        vm.prank(provider1);
        vm.expectEmit(false, true, false, false);
        emit MercuriusRegistry.ServiceRegistered(bytes32(0), provider1, "");
        registry.registerService(nameHash1, endpointHash1, 0, 1e6, true);
    }

    function test_registerService_uniqueIds() public {
        vm.prank(provider1);
        bytes32 sid1 = registry.registerService(nameHash1, endpointHash1, 0, 1e6, true);

        vm.warp(block.timestamp + 1);
        vm.prank(provider1);
        bytes32 sid2 = registry.registerService(nameHash1, endpointHash2, 0, 2e6, false);

        assertTrue(sid1 != sid2);
    }

    function test_registerService_multipleProviders() public {
        vm.prank(provider1);
        bytes32 sid1 = registry.registerService(nameHash1, endpointHash1, 0, 1e6, true);

        vm.prank(provider2);
        bytes32 sid2 = registry.registerService(nameHash2, endpointHash2, 1, 5e6, false);

        assertTrue(sid1 != sid2);

        MercuriusRegistry.Service memory svc1 = registry.getService(sid1);
        MercuriusRegistry.Service memory svc2 = registry.getService(sid2);
        assertEq(svc1.provider, provider1);
        assertEq(svc2.provider, provider2);
    }

    // ──────────────────── updateService ───────────────────────────

    function test_updateService_byProvider_succeeds() public {
        vm.prank(provider1);
        bytes32 sid = registry.registerService(nameHash1, endpointHash1, 0, 1e6, true);

        vm.prank(provider1);
        registry.updateService(sid, 2e6);

        MercuriusRegistry.Service memory svc = registry.getService(sid);
        assertEq(svc.priceUsd6, 2e6);
    }

    function test_updateService_byNonProvider_reverts() public {
        vm.prank(provider1);
        bytes32 sid = registry.registerService(nameHash1, endpointHash1, 0, 1e6, true);

        vm.prank(address(0xDEAD));
        vm.expectRevert(MercuriusRegistry.NotProvider.selector);
        registry.updateService(sid, 2e6);
    }

    function test_updateService_emitsEvent() public {
        vm.prank(provider1);
        bytes32 sid = registry.registerService(nameHash1, endpointHash1, 0, 1e6, true);

        vm.prank(provider1);
        vm.expectEmit(true, false, false, true);
        emit MercuriusRegistry.ServiceUpdated(sid, 3e6);
        registry.updateService(sid, 3e6);
    }

    // ──────────────────── recordCall ──────────────────────────────

    function test_recordCall_byAgent_succeeds() public {
        vm.prank(provider1);
        bytes32 sid = registry.registerService(nameHash1, endpointHash1, 0, 1e6, true);

        vm.prank(agentAddr);
        registry.recordCall(sid, rater1, 1e6, true);

        MercuriusRegistry.Service memory svc = registry.getService(sid);
        assertEq(svc.totalCalls, 1);
    }

    function test_recordCall_byNonAgent_reverts() public {
        vm.prank(provider1);
        bytes32 sid = registry.registerService(nameHash1, endpointHash1, 0, 1e6, true);

        vm.prank(address(0xDEAD));
        vm.expectRevert(MercuriusRegistry.NotAgent.selector);
        registry.recordCall(sid, rater1, 1e6, true);
    }

    function test_recordCall_unknownService_reverts() public {
        bytes32 fakeSid = keccak256("fake");
        vm.prank(agentAddr);
        vm.expectRevert(MercuriusRegistry.ServiceUnknown.selector);
        registry.recordCall(fakeSid, rater1, 1e6, true);
    }

    function test_recordCall_incrementsTotalCalls() public {
        vm.prank(provider1);
        bytes32 sid = registry.registerService(nameHash1, endpointHash1, 0, 1e6, true);

        vm.startPrank(agentAddr);
        registry.recordCall(sid, rater1, 1e6, true);
        registry.recordCall(sid, rater2, 1e6, false);
        vm.stopPrank();

        MercuriusRegistry.Service memory svc = registry.getService(sid);
        assertEq(svc.totalCalls, 2);
    }

    function test_recordCall_emitsEvent() public {
        vm.prank(provider1);
        bytes32 sid = registry.registerService(nameHash1, endpointHash1, 0, 1e6, true);

        vm.prank(agentAddr);
        vm.expectEmit(true, true, false, true);
        emit MercuriusRegistry.CallRecorded(sid, rater1, 1e6, true);
        registry.recordCall(sid, rater1, 1e6, true);
    }

    // ──────────────────── rateService ─────────────────────────────

    function test_rateService_happyPath() public {
        vm.prank(provider1);
        bytes32 sid = registry.registerService(nameHash1, endpointHash1, 0, 1e6, true);

        // Agent records a call so rater1 can rate
        vm.prank(agentAddr);
        registry.recordCall(sid, rater1, 1e6, true);

        vm.prank(rater1);
        registry.rateService(sid, 8000, keccak256("great service"));

        assertEq(registry.hasRated(sid, rater1), true);
    }

    function test_rateService_unknownService_reverts() public {
        bytes32 fakeSid = keccak256("fake");
        vm.prank(rater1);
        vm.expectRevert(MercuriusRegistry.ServiceUnknown.selector);
        registry.rateService(fakeSid, 8000, keccak256(""));
    }

    function test_rateService_invalidRating_reverts() public {
        vm.prank(provider1);
        bytes32 sid = registry.registerService(nameHash1, endpointHash1, 0, 1e6, true);

        vm.prank(agentAddr);
        registry.recordCall(sid, rater1, 1e6, true);

        vm.prank(rater1);
        vm.expectRevert(MercuriusRegistry.InvalidRating.selector);
        registry.rateService(sid, 10001, keccak256(""));
    }

    function test_rateService_alreadyRated_reverts() public {
        vm.prank(provider1);
        bytes32 sid = registry.registerService(nameHash1, endpointHash1, 0, 1e6, true);

        vm.prank(agentAddr);
        registry.recordCall(sid, rater1, 1e6, true);

        vm.startPrank(rater1);
        registry.rateService(sid, 8000, keccak256("good"));
        vm.expectRevert(MercuriusRegistry.AlreadyRated.selector);
        registry.rateService(sid, 9000, keccak256("changed mind"));
        vm.stopPrank();
    }

    function test_rateService_withoutCall_reverts() public {
        vm.prank(provider1);
        bytes32 sid = registry.registerService(nameHash1, endpointHash1, 0, 1e6, true);

        // rater1 has not called the service -> must not be allowed to rate
        vm.prank(rater1);
        vm.expectRevert(MercuriusRegistry.NotCalled.selector);
        registry.rateService(sid, 8000, keccak256("review bomb"));
    }

    function test_rateService_averageAcrossRaters() public {
        vm.prank(provider1);
        bytes32 sid = registry.registerService(nameHash1, endpointHash1, 0, 1e6, true);

        vm.startPrank(agentAddr);
        registry.recordCall(sid, rater1, 1e6, true);
        registry.recordCall(sid, rater2, 1e6, true);
        vm.stopPrank();

        vm.prank(rater1);
        registry.rateService(sid, 8000, keccak256("good"));

        MercuriusRegistry.Service memory svc1 = registry.getService(sid);
        assertEq(svc1.ratingBps, 8000);
        assertEq(registry.ratingCount(sid), 1);

        vm.prank(rater2);
        registry.rateService(sid, 4000, keccak256("meh"));

        MercuriusRegistry.Service memory svc2 = registry.getService(sid);
        // average of 8000 and 4000 = 6000 (not just the latest rating)
        assertEq(svc2.ratingBps, 6000);
        assertEq(registry.ratingCount(sid), 2);
    }

    function test_rateService_emitsEvent() public {
        vm.prank(provider1);
        bytes32 sid = registry.registerService(nameHash1, endpointHash1, 0, 1e6, true);

        vm.prank(agentAddr);
        registry.recordCall(sid, rater1, 1e6, true);

        vm.prank(rater1);
        vm.expectEmit(true, true, false, true);
        emit MercuriusRegistry.ServiceRated(sid, rater1, 8000);
        registry.rateService(sid, 8000, keccak256("great"));
    }

    // ──────────────────── View functions ──────────────────────────

    function test_getService_unknownReverts() public {
        bytes32 fakeSid = keccak256("nonexistent");
        vm.expectRevert(MercuriusRegistry.ServiceUnknown.selector);
        registry.getService(fakeSid);
    }

    function test_getServicesByProvider_empty() public view {
        bytes32[] memory sids = registry.getServicesByProvider(provider1);
        assertEq(sids.length, 0);
    }

    function test_getServicesByProvider_multiple() public {
        vm.startPrank(provider1);
        registry.registerService(nameHash1, endpointHash1, 0, 1e6, true);
        vm.warp(block.timestamp + 1);
        registry.registerService(nameHash1, endpointHash2, 1, 2e6, false);
        vm.stopPrank();

        bytes32[] memory sids = registry.getServicesByProvider(provider1);
        assertEq(sids.length, 2);
    }

    function test_hasCalledService_false() public view {
        bytes32 sid = keccak256("fake");
        assertEq(registry.hasCalledService(sid, rater1), false);
    }

    function test_hasCalledService_true() public {
        vm.prank(provider1);
        bytes32 sid = registry.registerService(nameHash1, endpointHash1, 0, 1e6, true);

        vm.prank(agentAddr);
        registry.recordCall(sid, rater1, 1e6, true);

        assertTrue(registry.hasCalledService(sid, rater1));
    }
}
