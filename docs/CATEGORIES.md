# Mercurius Service Categories

Canonical category taxonomy for services registered in the Mercurius registry.

## Categories

| Category | Description | Example Agent |
|----------|-------------|---------------|
| `signal-feed` | Trading signals, alpha generation | Cassandra |
| `contract-deploy` | Smart contract deployment and verification | Hephaestus |
| `audit` | Security audits, vulnerability scanning | Kratos |
| `identity-lookup` | Cross-chain identity resolution | Janus |
| `fact-check` | Content verification, fact-checking | Veritas |
| `yield-optimizer` | Yield farming strategies | Surya |
| `prediction-market` | Prediction market operations | Oracle |
| `portfolio-guardian` | Portfolio monitoring and alerts | Argus |
| `data-feed` | Generic data oracles | - |
| `llm-service` | LLM inference services | - |
| `compute` | General compute services | - |

## Validation

Services must register with exactly one category from this list. Unknown categories are rejected at the API level.
