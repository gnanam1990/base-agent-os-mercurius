import { Hono } from 'hono';
import { recordCallForRating } from './services.js';

const app = new Hono();

// In-memory ledger (replace with SQLite in production)
const ledger: Array<{
  call_id: string;
  service_id: string;
  requester: string;
  amount_paid_usd: number;
  success: boolean;
  latency_ms: number;
  timestamp: number;
}> = [];

app.post('/api/ledger', async (c) => {
  const body = await c.req.json();
  const { service_id, requester, amount_paid_usd, success, latency_ms } = body;

  const entry = {
    call_id: `call_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    service_id,
    requester,
    amount_paid_usd,
    success,
    latency_ms,
    timestamp: Math.floor(Date.now() / 1000),
  };

  ledger.push(entry);

  // Record call for rating eligibility
  recordCallForRating(service_id, requester);

  return c.json({
    call_id: entry.call_id,
    recorded: true,
    tx_data: {
      to: process.env.MERCURIUS_REGISTRY_ADDR,
      function: 'recordCall',
      args: [service_id, requester, BigInt(Math.floor(amount_paid_usd * 1e6)), success],
    },
  });
});

app.get('/api/services/:id/ledger', async (c) => {
  const id = c.req.param('id');
  const limit = parseInt(c.req.query('limit') || '50');

  const entries = ledger
    .filter((e) => e.service_id === id)
    .sort((a, b) => b.timestamp - a.timestamp)
    .slice(0, limit);

  return c.json({
    service_id: id,
    entries,
    total: entries.length,
  });
});

export default app;
