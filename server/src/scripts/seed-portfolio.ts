import { keccak256, toHex } from 'viem';

const PORTFOLIO_AGENTS = [
  { name: 'Cassandra', category: 'signal-feed', endpoint: 'https://api.cassandra.base-agent-os.com' },
  { name: 'Hephaestus', category: 'contract-deploy', endpoint: 'https://api.hephaestus.base-agent-os.com' },
  { name: 'Kratos', category: 'audit', endpoint: 'https://api.kratos.base-agent-os.com' },
  { name: 'Argus', category: 'portfolio-guardian', endpoint: 'https://api.argus.base-agent-os.com' },
  { name: 'Veritas', category: 'fact-check', endpoint: 'https://api.veritas.base-agent-os.com' },
  { name: 'Janus', category: 'identity-lookup', endpoint: 'https://api.janus.base-agent-os.com' },
  { name: 'Oracle', category: 'prediction-market', endpoint: 'https://api.oracle.base-agent-os.com' },
  { name: 'Surya', category: 'yield-optimizer', endpoint: 'https://api.surya.base-agent-os.com' },
  { name: 'Ananta', category: 'data-feed', endpoint: 'https://api.ananta.base-agent-os.com' },
];

export async function seedPortfolio(registryAddress: string, agentPk: string, rpcUrl: string) {
  const { createPublicClient, http, encodeFunctionData } = await import('viem');
  const { base } = await import('viem/chains');

  console.log('Seeding portfolio agents...');

  for (const agent of PORTFOLIO_AGENTS) {
    const nameHash = keccak256(toHex(agent.name));
    const endpointHash = keccak256(toHex(agent.endpoint));

    console.log(`  ${agent.name} (${agent.category}): nameHash=${nameHash}, endpointHash=${endpointHash}`);
  }

  console.log('Seed data prepared. Execute registerService calls via MercuriusRegistry.');
  return PORTFOLIO_AGENTS.map((a) => ({
    name: a.name,
    category: a.category,
    providerNameHash: keccak256(toHex(a.name)),
    endpointHash: keccak256(toHex(a.endpoint)),
    pricingModel: 0, // per_call
    priceUsd6: BigInt(1e6), // $1
    x402Supported: true,
  }));
}

// CLI entry point
if (process.argv[1]?.endsWith('seed-portfolio.ts')) {
  const registryAddr = process.env.MERCURIUS_REGISTRY_ADDR;
  const pk = process.env.DEPLOYER_PK || process.env.AGENT_PK;
  const rpc = process.env.BASE_MAINNET_RPC;

  if (!registryAddr || !pk || !rpc) {
    console.error('Required: MERCURIUS_REGISTRY_ADDR, DEPLOYER_PK/AGENT_PK, BASE_MAINNET_RPC');
    process.exit(1);
  }

  seedPortfolio(registryAddr, pk, rpc)
    .then((data) => console.log(JSON.stringify(data, null, 2)))
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}
