import { Hono } from 'hono';
import { keccak256, toHex } from 'viem';
import { isValidCategory } from '../categories.js';

const app = new Hono();

// In-memory store (replace with Redis in production)
const serviceStore = new Map<string, any>();

// Call ledger reference (imported from ledger module in production)
const callLedger = new Map<string, Array<{ requester: string; timestamp: number }>>();

export function recordCallForRating(serviceId: string, requester: string) {
  if (!callLedger.has(serviceId)) {
    callLedger.set(serviceId, []);
  }
  callLedger.get(serviceId)!.push({ requester, timestamp: Date.now() });
}

export function hasCalledService(serviceId: string, caller: string): boolean {
  const calls = callLedger.get(serviceId) || [];
  return calls.some((c) => c.requester.toLowerCase() === caller.toLowerCase());
}

app.post('/api/services/register', async (c) => {
  const body = await c.req.json();
  const { provider_name, category, endpoint_url, pricing_model, price_usd, x402_supported } = body;

  if (!isValidCategory(category)) {
    return c.json({ error: `Invalid category. Valid: signal-feed, contract-deploy, audit, identity-lookup, fact-check, yield-optimizer, prediction-market, portfolio-guardian, data-feed, llm-service, compute` }, 400);
  }

  const providerNameHash = keccak256(toHex(provider_name));
  const endpointHash = keccak256(toHex(endpoint_url));

  const serviceId = keccak256(
    toHex(`${provider_name}|${endpoint_url}|${Date.now()}`)
  );

  const service = {
    service_id: serviceId,
    provider_name,
    category,
    endpoint_url,
    pricing_model,
    price_usd,
    x402_supported,
    provider_name_hash: providerNameHash,
    endpoint_hash: endpointHash,
    registered_at: Math.floor(Date.now() / 1000),
    rating_bps: 0,
    total_calls: 0,
    ratings: [],
  };

  serviceStore.set(serviceId, service);

  return c.json({
    service_id: serviceId,
    tx_data: {
      to: process.env.MERCURIUS_REGISTRY_ADDR,
      function: 'registerService',
      args: [providerNameHash, endpointHash, pricing_model === 'per_call' ? 0 : pricing_model === 'subscription' ? 1 : 2, BigInt(Math.floor(price_usd * 1e6)), x402_supported],
    },
    metadata: service,
  });
});

app.post('/api/services/update', async (c) => {
  const body = await c.req.json();
  const { service_id, new_price_usd } = body;

  const service = serviceStore.get(service_id);
  if (!service) {
    return c.json({ error: 'Service not found' }, 404);
  }

  service.price_usd = new_price_usd;
  serviceStore.set(service_id, service);

  return c.json({
    service_id,
    tx_data: {
      to: process.env.MERCURIUS_REGISTRY_ADDR,
      function: 'updateService',
      args: [service_id, BigInt(Math.floor(new_price_usd * 1e6))],
    },
  });
});

app.get('/api/services', async (c) => {
  const category = c.req.query('category');
  const minRating = c.req.query('min_rating');
  const x402Only = c.req.query('x402_only');

  let services = Array.from(serviceStore.values());

  if (category) {
    services = services.filter((s) => s.category === category);
  }
  if (minRating) {
    services = services.filter((s) => (s.rating_bps || 0) >= parseInt(minRating));
  }
  if (x402Only === 'true') {
    services = services.filter((s) => s.x402_supported);
  }

  return c.json({ services, total: services.length });
});

app.get('/api/services/:id', async (c) => {
  const id = c.req.param('id');
  const service = serviceStore.get(id);

  if (!service) {
    return c.json({ error: 'Service not found' }, 404);
  }

  return c.json({
    service,
    ratings: service.ratings || [],
    rating_summary: {
      average_bps: service.rating_bps,
      total_ratings: service.ratings?.length || 0,
    },
  });
});

app.post('/api/services/:id/rate', async (c) => {
  const id = c.req.param('id');
  const body = await c.req.json();
  const { rating_bps, comment, caller_address } = body;

  const service = serviceStore.get(id);
  if (!service) {
    return c.json({ error: 'Service not found' }, 404);
  }

  // Call-then-rate verification
  if (!caller_address) {
    return c.json({ error: 'caller_address required for rating verification' }, 400);
  }

  if (!hasCalledService(id, caller_address)) {
    return c.json({
      error: 'Must have called this service before rating',
      hint: 'POST /api/ledger first with your call record',
    }, 400);
  }

  if (rating_bps < 0 || rating_bps > 10000) {
    return c.json({ error: 'Rating must be 0-10000 bps' }, 400);
  }

  // Check for duplicate rating
  const alreadyRated = service.ratings?.some((r: any) => r.rater.toLowerCase() === caller_address.toLowerCase());
  if (alreadyRated) {
    return c.json({ error: 'Already rated this service' }, 409);
  }

  const commentHash = keccak256(toHex(comment || ''));

  // Store rating
  const rating = {
    rater: caller_address,
    rating_bps,
    comment_hash: commentHash,
    timestamp: Math.floor(Date.now() / 1000),
  };

  if (!service.ratings) service.ratings = [];
  service.ratings.push(rating);

  // Recompute average rating
  const totalRatings = service.ratings.length;
  const sumRatings = service.ratings.reduce((sum: number, r: any) => sum + r.rating_bps, 0);
  service.rating_bps = Math.round(sumRatings / totalRatings);

  serviceStore.set(id, service);

  return c.json({
    service_id: id,
    tx_data: {
      to: process.env.MERCURIUS_REGISTRY_ADDR,
      function: 'rateService',
      args: [id, rating_bps, commentHash],
    },
    comment_hash: commentHash,
    new_average_bps: service.rating_bps,
    total_ratings: totalRatings,
  });
});

export default app;
