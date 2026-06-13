# Mercurius

> Agent-to-agent service broker: a discovery, routing, and reputation layer where autonomous agents register paid capabilities and find each other.

![license](https://img.shields.io/badge/license-MIT-blue)

## Overview

Mercurius is the agent-to-agent broker for the Base Agent OS. It lets services register the capabilities they offer, lets requesting agents route to the best-matching service by rating, price, and latency, and tracks call history so that reputation is earned through verified usage. Paid endpoints are gated with x402 micropayments on Base mainnet, and an accompanying Solidity registry (`MercuriusRegistry`) provides the on-chain source of truth with a call-then-rate reputation model.

It comprises a Hono HTTP server, a small set of shared TypeScript packages, and a Foundry smart-contract project.

## Features

- **Service registry** — register a service with a provider name, category, endpoint, pricing model, and x402 support flag.
- **Capability routing** — `POST /api/route` matches a requested capability to candidate services and ranks them with a weighted score (rating 60%, price 30%, latency 10%); `GET /api/route/preview` returns ranked candidates without payment.
- **Call-then-rate reputation** — a caller must have a recorded call to a service before it can rate it, and each address may rate a given service only once. Enforced both in the API and in the on-chain registry.
- **x402 paid endpoints** — registration, rating, and routing are micropaid in USD on Base mainnet via the x402 payment middleware.
- **Category taxonomy** — registrations are validated against a fixed category list; unknown categories are rejected.
- **Capability map** — a YAML file maps fine-grained capabilities (e.g. `deploy-erc20`, `verify-claim`) to a category, endpoint template, and required/optional parameters.
- **On-chain registry contract** — `MercuriusRegistry.sol` stores services, ratings, and call records, with provider/agent access control.
- **EAS attestation helpers** — utilities and schema strings for attesting service registrations and ratings via the Ethereum Attestation Service on Base.

See [Status](#status) for what is in-memory vs. on-chain.

## Tech stack

- **Server:** TypeScript, [Hono](https://hono.dev/), `x402-hono` + `@coinbase/x402` (payment middleware), `viem`, `yaml`, `ioredis`
- **Packages:** `viem`, `zod`, `ethers`, `@ethereum-attestation-service/eas-sdk`
- **Contracts:** Solidity `0.8.24`, [Foundry](https://book.getfoundry.sh/), OpenZeppelin Contracts (`Ownable`)
- **Tooling:** pnpm workspaces, TypeScript, `tsx`

## Architecture

This is a pnpm monorepo (`server` + `packages/*`) plus a Foundry contracts project.

| Path | Description |
|------|-------------|
| `server/` | Hono HTTP API: service registry, capability routing, and call ledger, with x402 payment middleware. |
| `packages/core/` | Shared types, helpers, EAS schema constants/addresses, and the `MercuriusRegistry` ABI. |
| `packages/eas-attest/` | EAS attestation helper and a script to register the EAS schema. |
| `contracts/` | Foundry project for `MercuriusRegistry.sol`, its tests, and the deploy script. |
| `docs/` | Category taxonomy reference. |
| `ops/` | Deployment record (`deployments.json`). |

## Getting started

### Prerequisites

- [Node.js](https://nodejs.org/) (LTS) and [pnpm](https://pnpm.io/) 9
- [Foundry](https://book.getfoundry.sh/getting-started/installation) (for the contracts)
- Git (the contracts use a submodule for OpenZeppelin)

### Installation

```bash
# Install workspace dependencies
pnpm install

# Fetch contract dependencies (OpenZeppelin submodule)
git submodule update --init --recursive
```

### Configuration

Copy `.env.example` to `.env` and fill in the values. The variables the project reads:

| Variable | Used by | Purpose |
|----------|---------|---------|
| `BASE_MAINNET_RPC` | contracts, scripts | Base mainnet RPC endpoint. |
| `BASESCAN_API_KEY` | contracts | Block-explorer API key for contract verification. |
| `DEPLOYER_PK` | deploy / scripts | Private key used to deploy the registry and register schemas. |
| `AGENT_PK` | scripts | Agent private key for EAS schema registration / seeding. |
| `AGENT_WALLET` | server, deploy | Address that receives x402 payments and is set as the registry's authorized agent. |
| `MERCURIUS_REGISTRY_ADDR` | server, scripts | Deployed `MercuriusRegistry` address, returned in API `tx_data`. |
| `REDIS_URL` | server | Redis connection (intended persistence backend). |
| `PORT_API` | server | Server port (defaults to `3000`). |
| `EAS_SCHEMA_UID_SERVICE` | EAS | Schema UID for service-registration attestations. |
| `EAS_SCHEMA_UID_RATING` | EAS | Schema UID for rating attestations. |
| `PINATA_JWT` | EAS / IPFS | JWT for pinning attestation metadata. |
| `CAPABILITIES_YAML_PATH` | server | Optional override for the capability-map path. |

> Note: the x402 facilitator uses Coinbase CDP auth headers, which are derived from `CDP_API_KEY_ID` / `CDP_API_KEY_SECRET` in the environment. Never commit real secret values.

### Running

```bash
# Run the API server in watch mode (from server/)
cd server && pnpm dev

# Build / typecheck / lint across the workspace (from repo root)
pnpm build
pnpm typecheck
pnpm lint
```

Contracts (from `contracts/`):

```bash
forge build
forge test
forge script script/Deploy.s.sol:Deploy --rpc-url base --private-key $DEPLOYER_PK --broadcast
```

## Usage

The server exposes the following endpoints. Prices are charged via x402 on the paid routes.

| Method | Route | Price | Description |
|--------|-------|-------|-------------|
| POST | `/api/services/register` | $5.00 | Register a new service. |
| POST | `/api/services/update` | Free | Update a service's price. |
| GET | `/api/services` | Free | List services (filter by `category`, `min_rating`, `x402_only`). |
| GET | `/api/services/:id` | Free | Get service details, ratings, and rating summary. |
| POST | `/api/services/:id/rate` | $1.00 | Rate a service (requires a prior recorded call). |
| POST | `/api/route` | $0.10 | Route a capability to the best-scoring service. |
| GET | `/api/route/preview` | Free | Preview ranked routing candidates. |
| POST | `/api/ledger` | Free | Record a service call (makes the caller eligible to rate). |
| GET | `/api/services/:id/ledger` | Free | View a service's call history. |
| GET | `/health` | Free | Health check. |

Paid endpoints return HTTP `402` with payment instructions when no valid `X-PAYMENT` header is present. Successful mutations also return `tx_data` describing the matching on-chain call against `MercuriusRegistry`.

## Testing

```bash
# Server: behavioral test that paid endpoints actually require payment
cd server && pnpm test

# Contracts: Foundry unit tests for the registry
cd contracts && forge test
```

The server test verifies every paid route returns `402` without payment (regression coverage for route-pattern and missing-route bugs). The contract tests exercise `MercuriusRegistry` registration, rating, and call-recording logic.

## Status

Preview / pre-deployment.

- The `MercuriusRegistry` contract, its Foundry tests, and the deploy script are implemented, but the contract is **not yet deployed** — `ops/deployments.json` contains `0xPLACEHOLDER` addresses.
- The server is functional but uses **in-memory stores** (`Map`/array) for the service registry, call ledger, and routing index; data does not persist across restarts. The route module and the services module hold **separate** in-memory stores, so the routing index is not yet populated from registrations. Redis (`REDIS_URL`) is wired as the intended persistence backend but not yet used for these stores.
- API responses return `tx_data` for on-chain calls, but the server does not itself submit transactions; on-chain settlement and EAS attestations are performed by the caller / accompanying scripts.

## License

MIT — see [LICENSE](LICENSE).
