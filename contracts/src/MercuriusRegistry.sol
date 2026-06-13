// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

/// @title MercuriusRegistry
/// @notice On-chain service registry for the Mercurius agent-to-agent broker.
contract MercuriusRegistry is Ownable {
    // ──────────────────────────── Errors ────────────────────────────
    error NotProvider();
    error NotAgent();
    error ServiceUnknown();
    error InvalidRating();
    error AlreadyRated();
    error NotCalled();

    // ──────────────────────────── Events ───────────────────────────
    event ServiceRegistered(bytes32 indexed serviceId, address indexed provider, string category);
    event ServiceUpdated(bytes32 indexed serviceId, uint128 newPriceUsd6);
    event ServiceRated(bytes32 indexed serviceId, address indexed rater, uint16 ratingBps);
    event CallRecorded(bytes32 indexed serviceId, address indexed requester, uint256 amountPaidUsd, bool success);

    // ──────────────────────────── Structs ──────────────────────────
    struct Service {
        address provider;
        bytes32 providerNameHash;
        bytes32 endpointHash;
        uint8 pricingModel; // 0=per_call, 1=subscription, 2=volume_tier
        uint128 priceUsd6; // price in USD * 1e6
        bool x402Supported;
        uint64 registeredAt;
        uint16 ratingBps; // 0..10000 (basis points)
        uint64 totalCalls;
    }

    struct Rating {
        address rater;
        uint16 ratingBps;
        uint64 ratedAt;
        bytes32 commentHash;
    }

    // ──────────────────────────── Storage ──────────────────────────
    mapping(bytes32 => Service) public services;
    mapping(address => bytes32[]) public servicesByProvider;
    mapping(bytes32 => mapping(address => Rating)) public ratings;
    mapping(bytes32 => mapping(address => bool)) public hasRated;
    mapping(bytes32 => mapping(address => bool)) public hasCalled;
    mapping(bytes32 => uint64) public ratingCount;

    address public agent;

    // ──────────────────────────── Constructor ──────────────────────
    /// @param _agent Address authorized to record calls.
    constructor(address _agent) Ownable(msg.sender) {
        agent = _agent;
    }

    // ──────────────────────────── Admin ────────────────────────────
    /// @notice Update the authorized agent address. Only owner.
    /// @param _newAgent New agent address.
    function setAgent(address _newAgent) external onlyOwner {
        agent = _newAgent;
    }

    // ──────────────────────────── Mutations ────────────────────────
    /// @notice Register a new service in the registry.
    /// @param providerNameHash Keccak256 hash of the provider name.
    /// @param endpointHash Keccak256 hash of the endpoint URL.
    /// @param pricingModel 0=per_call, 1=subscription, 2=volume_tier.
    /// @param priceUsd6 Price in USD with 6 decimals.
    /// @param x402Supported Whether x402 payments are supported.
    /// @return serviceId The unique service identifier.
    function registerService(
        bytes32 providerNameHash,
        bytes32 endpointHash,
        uint8 pricingModel,
        uint128 priceUsd6,
        bool x402Supported
    ) external returns (bytes32 serviceId) {
        serviceId = keccak256(abi.encodePacked(msg.sender, providerNameHash, endpointHash, block.timestamp));

        services[serviceId] = Service({
            provider: msg.sender,
            providerNameHash: providerNameHash,
            endpointHash: endpointHash,
            pricingModel: pricingModel,
            priceUsd6: priceUsd6,
            x402Supported: x402Supported,
            registeredAt: uint64(block.timestamp),
            ratingBps: 0,
            totalCalls: 0
        });

        servicesByProvider[msg.sender].push(serviceId);

        emit ServiceRegistered(serviceId, msg.sender, "");
    }

    /// @notice Update the price of an existing service. Only the provider can call.
    /// @param serviceId The service to update.
    /// @param newPriceUsd6 New price in USD with 6 decimals.
    function updateService(bytes32 serviceId, uint128 newPriceUsd6) external {
        if (services[serviceId].provider != msg.sender) revert NotProvider();
        services[serviceId].priceUsd6 = newPriceUsd6;
        emit ServiceUpdated(serviceId, newPriceUsd6);
    }

    /// @notice Rate a service. Caller must have called the service at least once.
    /// @param serviceId The service to rate.
    /// @param _ratingBps Rating in basis points (0..10000).
    /// @param commentHash Hash of the review comment.
    function rateService(bytes32 serviceId, uint16 _ratingBps, bytes32 commentHash) external {
        if (services[serviceId].provider == address(0)) revert ServiceUnknown();
        if (_ratingBps > 10000) revert InvalidRating();
        if (!hasCalled[serviceId][msg.sender]) revert NotCalled();
        if (hasRated[serviceId][msg.sender]) revert AlreadyRated();

        hasRated[serviceId][msg.sender] = true;
        ratings[serviceId][msg.sender] = Rating({
            rater: msg.sender,
            ratingBps: _ratingBps,
            ratedAt: uint64(block.timestamp),
            commentHash: commentHash
        });

        // Update average rating using incremental average.
        // newAvg = (oldAvg * priorRaters + newRating) / (priorRaters + 1)
        Service storage svc = services[serviceId];
        uint256 priorRaters = ratingCount[serviceId];
        svc.ratingBps = uint16((uint256(svc.ratingBps) * priorRaters + _ratingBps) / (priorRaters + 1));
        ratingCount[serviceId] = uint64(priorRaters + 1);

        emit ServiceRated(serviceId, msg.sender, _ratingBps);
    }

    /// @notice Record a call to a service. Only the authorized agent can call.
    /// @param serviceId The service that was called.
    /// @param requester Address of the requester.
    /// @param amountPaidUsd Amount paid in USD (uint256 for flexibility).
    /// @param success Whether the call succeeded.
    function recordCall(
        bytes32 serviceId,
        address requester,
        uint256 amountPaidUsd,
        bool success
    ) external {
        if (msg.sender != agent) revert NotAgent();
        if (services[serviceId].provider == address(0)) revert ServiceUnknown();

        services[serviceId].totalCalls++;
        hasCalled[serviceId][requester] = true;

        emit CallRecorded(serviceId, requester, amountPaidUsd, success);
    }

    /// @notice Update the on-chain rating aggregate. Only the authorized agent can call.
    /// @dev Called after off-chain computation of average from all ratings.
    /// @param serviceId The service to update.
    /// @param newRatingBps New aggregate rating in basis points.
    function setRating(bytes32 serviceId, uint16 newRatingBps) external {
        if (msg.sender != agent) revert NotAgent();
        if (services[serviceId].provider == address(0)) revert ServiceUnknown();
        if (newRatingBps > 10000) revert InvalidRating();
        services[serviceId].ratingBps = newRatingBps;
    }

    // ──────────────────────────── Views ────────────────────────────
    /// @notice Get full service details.
    /// @param serviceId The service ID.
    /// @return svc The service struct.
    function getService(bytes32 serviceId) external view returns (Service memory svc) {
        if (services[serviceId].provider == address(0)) revert ServiceUnknown();
        svc = services[serviceId];
    }

    /// @notice Get all services registered by a provider.
    /// @param provider The provider address.
    /// @return serviceIds Array of service IDs.
    function getServicesByProvider(address provider) external view returns (bytes32[] memory serviceIds) {
        serviceIds = servicesByProvider[provider];
    }

    /// @notice Check if an address has called a service.
    /// @param serviceId The service ID.
    /// @param caller The caller address.
    /// @return True if the caller has called this service.
    function hasCalledService(bytes32 serviceId, address caller) external view returns (bool) {
        return hasCalled[serviceId][caller];
    }
}
