/**
 * Behavioral test for x402 payment-gating configuration.
 *
 * Verifies that every endpoint advertised as PAID actually requires payment
 * (HTTP 402 when no X-PAYMENT header is present), including:
 *   - the dynamic rate path with a real service id (regression for the
 *     `:id` vs glob route-pattern bug), and
 *   - /api/route (regression for the missing-route bug).
 *
 * Run with: AGENT_WALLET=0x... tsx src/x402.test.ts
 */
import assert from 'node:assert';

// The middleware reads AGENT_WALLET at import time, so set a valid address first.
process.env.AGENT_WALLET =
  process.env.AGENT_WALLET || '0x0000000000000000000000000000000000000001';

const { Hono } = await import('hono');
const { x402 } = await import('./x402.js');

// Reconstruct the same wiring as index.ts.
const app = new Hono();
app.use('/api/services/register', x402);
app.use('/api/services/:id/rate', x402);
app.use('/api/route', x402);

// Downstream handlers that would run ONLY if payment were (incorrectly) skipped.
app.post('/api/services/register', (c) => c.json({ leaked: true }));
app.post('/api/services/:id/rate', (c) => c.json({ leaked: true }));
app.post('/api/route', (c) => c.json({ leaked: true }));
app.get('/api/services', (c) => c.json({ free: true }));

const jsonHeaders = { Accept: 'application/json' };

async function expect402(path: string, label: string) {
  const res = await app.request(path, { method: 'POST', headers: jsonHeaders });
  assert.strictEqual(
    res.status,
    402,
    `${label}: expected 402 (payment required) but got ${res.status}`,
  );
  const body = (await res.json()) as Record<string, unknown>;
  assert.ok(
    !('leaked' in body),
    `${label}: handler ran without payment — endpoint is NOT payment-gated`,
  );
  console.log(`  ok  ${label} -> 402`);
}

async function expectFree(path: string, label: string) {
  const res = await app.request(path, { method: 'GET', headers: jsonHeaders });
  assert.strictEqual(res.status, 200, `${label}: expected 200 but got ${res.status}`);
  console.log(`  ok  ${label} -> 200 (free)`);
}

console.log('x402 payment-gating behavioral test:');

// Paid: static path.
await expect402('/api/services/register', 'POST /api/services/register ($5.00)');

// Paid: dynamic rate path with a REAL service id (64-hex). This is the case the
// old `/api/services/:id/rate` literal pattern failed to match -> bypass.
await expect402(
  '/api/services/0x' + 'a'.repeat(64) + '/rate',
  'POST /api/services/:id/rate ($1.00)',
);

// Paid: routing endpoint (was missing from the routes config -> bypass).
await expect402('/api/route', 'POST /api/route ($0.10)');

// Free: must remain unauthenticated/ungated.
await expectFree('/api/services', 'GET /api/services (free)');

console.log('\nAll x402 payment-gating assertions passed.');
