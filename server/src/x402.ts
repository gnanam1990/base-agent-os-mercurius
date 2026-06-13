import { paymentMiddleware } from 'x402-hono';
import { createCdpAuthHeaders } from '@coinbase/x402';

// Coinbase CDP facilitator for Base mainnet. The previous hard-coded URL
// (`https://api.coinbase.com/api/v2/x402`) pointed at the wrong host and carried
// no auth headers, so mainnet verify/settle would fail. The CDP facilitator
// lives at api.cdp.coinbase.com and requires JWT auth headers derived from
// CDP_API_KEY_ID / CDP_API_KEY_SECRET (handled by createCdpAuthHeaders).
const facilitator = {
  url: 'https://api.cdp.coinbase.com/platform/v2/x402',
  createAuthHeaders: createCdpAuthHeaders(),
} as const;

// Paid endpoints on Base mainnet. Route patterns use x402-hono glob syntax
// (`*` matches a path segment); Hono's `:param` syntax is NOT understood by the
// payment middleware and would be matched literally, leaving the route unpaid.
//
// `network: 'base'` pins settlement to Base mainnet — omitting it defaults the
// middleware to `base-sepolia` (testnet), which would not collect real payment.
export const x402 = paymentMiddleware(
  process.env.AGENT_WALLET as `0x${string}`,
  {
    '/api/services/register': { price: '$5.00', network: 'base' },
    '/api/services/*/rate': { price: '$1.00', network: 'base' },
    '/api/route': { price: '$0.10', network: 'base' },
  },
  facilitator
);
