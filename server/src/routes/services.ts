import { Hono } from 'hono';
import { keccak256, toHex } from 'viem';
import { isValidCategory } from '../categories.js';

const app = new Hono();

// In-memory store (replace with Redis in production)
const serviceStore = new Map<string, any>();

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

  return c.json({ service });
});

app.post('/api/services/:id/rate', async (c) => {
  const id = c.req.param('id');
  const body = await c.req.json();
  const { rating_bps, comment } = body;

  const service = serviceStore.get(id);
  if (!service) {
    return c.json({ error: 'Service not found' }, 404);
  }

  if (rating_bps < 0 || rating_bps > 10000) {
    return c.json({ error: 'Rating must be 0-10000 bps' }, 400);
  }

  const commentHash = keccak256(toHex(comment || ''));

  return c.json({
    service_id: id,
    tx_data: {
      to: process.env.MERCURIUS_REGISTRY_ADDR,
      function: 'rateService',
      args: [id, rating_bps, commentHash],
    },
    comment_hash: commentHash,
  });
});

export default app;
