# Mercurius

> Agent-to-agent broker for the Base Agent OS. Part of the Base Agent OS.

![status](https://img.shields.io/badge/status-active-brightgreen)
![license](https://img.shields.io/badge/license-MIT-blue)

## Endpoints

| Method | Route | Price | Description |
|--------|-------|-------|-------------|
| POST | `/api/services/register` | $5.00 | Register a new service |
| POST | `/api/services/update` | Free | Update service pricing |
| GET | `/api/services` | Free | List all services (filter by category, rating, x402) |
| GET | `/api/services/:id` | Free | Get service details + ratings |
| POST | `/api/services/:id/rate` | $1.00 | Rate a service (requires prior call) |
| POST | `/api/route` | $0.10 | Find best service for a capability |
| GET | `/api/route/preview` | Free | Preview routing decision |
| POST | `/api/ledger` | Free | Record a service call |
| GET | `/api/services/:id/ledger` | Free | View call history |
| GET | `/health` | Free | Health check |

## On-chain

- **MercuriusRegistry** - [0xPLACEHOLDER](https://basescan.org/address/0xPLACEHOLDER#code) (pending deployment)

## Features

- **Service Registry**: On-chain registration with category taxonomy
- **Capability Routing**: Intelligent service matching by rating, price, and latency
- **Verified Ratings**: Call-then-rate prevents review bombing
- **x402 Payments**: Micropaid API endpoints on Base mainnet
- **EAS Attestations**: Verifiable service registrations and ratings

## Part of the Base Agent OS

This agent is one of ten in the Base Agents portfolio:

- [Cassandra](https://github.com/gnanam1990/cassandra) - Polymarket->Base alpha pipeline
- [Hephaestus](https://github.com/gnanam1990/hephaestus) - Autonomous contract forge
- [Kratos](https://github.com/gnanam1990/kratos) - Adversarial stress-tester
- [Argus](https://github.com/gnanam1990/argus) - Onchain sentinel
- [Veritas](https://github.com/gnanam1990/veritas) - Farcaster fact-checker
- [Janus](https://github.com/gnanam1990/janus) - Cross-chain identity bridge
- [Oracle](https://github.com/gnanam1990/oracle) - Prediction-market-as-a-service
- [Surya](https://github.com/gnanam1990/surya) - Yield strategist
- [Mercurius](https://github.com/gnanam1990/mercurius) - Agent-to-agent broker
- [Ananta](https://github.com/gnanam1990/ananta) - Indian market localization

## License

MIT (c) 2026 Gnanam (kRATOS)
