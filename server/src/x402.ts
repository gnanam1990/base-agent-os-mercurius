import { paymentMiddleware } from 'x402-hono';

export const x402 = paymentMiddleware(
  process.env.AGENT_WALLET as `0x${string}`,
  {
    '/api/services/register': '$5.00',
    '/api/services/:id/rate': '$1.00',
  },
  { url: 'https://api.coinbase.com/api/v2/x402' }
);
