import { Hono } from 'hono';
import { readFileSync } from 'fs';
import { parse } from 'yaml';
import { join } from 'path';

interface CapabilityEntry {
  category: string;
  service_pattern: string;
  endpoint_template: string;
  required_params: string[];
  optional_params: string[];
}

interface ServiceCandidate {
  service_id: string;
  category: string;
  endpoint_url: string;
  rating_bps: number;
  price_usd: number;
  latency_p50_ms: number;
}

// Load capabilities YAML
const capPath = join(import.meta.dirname, '..', 'capabilities.yaml');
const capData = parse(readFileSync(capPath, 'utf-8'));
const capabilities: Record<string, CapabilityEntry> = capData.capabilities;

const app = new Hono();

// In-memory service store (shared with services route in production)
const serviceStore = new Map<string, any>();

function scoreService(svc: ServiceCandidate): number {
  const ratingScore = (svc.rating_bps / 10000) * 60;
  const priceScore = Math.max(0, (1 - svc.price_usd / 100)) * 30;
  const latencyScore = Math.max(0, (1 - svc.latency_p50_ms / 5000)) * 10;
  return ratingScore + priceScore + latencyScore;
}

app.post('/api/route', async (c) => {
  const body = await c.req.json();
  const { capability, params, max_price_usd, requester_agent } = body;

  const cap = capabilities[capability];
  if (!cap) {
    return c.json({ error: `Unknown capability: ${capability}` }, 400);
  }

  // Validate required params
  for (const param of cap.required_params) {
    if (!(param in params)) {
      return c.json({ error: `Missing required param: ${param}` }, 400);
    }
  }

  // Find matching services
  const candidates: ServiceCandidate[] = [];
  for (const [, svc] of serviceStore) {
    if (svc.category === cap.category && svc.price_usd <= max_price_usd) {
      candidates.push({
        service_id: svc.service_id,
        category: svc.category,
        endpoint_url: svc.endpoint_url,
        rating_bps: svc.rating_bps || 0,
        price_usd: svc.price_usd,
        latency_p50_ms: svc.latency_p50_ms || 1000,
      });
    }
  }

  if (candidates.length === 0) {
    return c.json({ error: 'No service available for this capability within price limit' }, 404);
  }

  // Score and sort
  candidates.sort((a, b) => scoreService(b) - scoreService(a));
  const selected = candidates[0];

  // Build endpoint URL with params
  let endpointUrl = cap.endpoint_template;
  for (const [key, value] of Object.entries(params)) {
    endpointUrl = endpointUrl.replace(`{${key}}`, String(value));
  }

  return c.json({
    selected_service: selected,
    endpoint_url: endpointUrl,
    estimated_price_usd: selected.price_usd,
    payment_instructions: {
      method: 'x402',
      recipient: selected.service_id,
      amount_usd: selected.price_usd,
    },
    alternatives: candidates.slice(1, 3).map((c) => ({
      service_id: c.service_id,
      price_usd: c.price_usd,
      rating_bps: c.rating_bps,
    })),
  });
});

app.get('/api/route/preview', async (c) => {
  const capability = c.req.query('capability');
  const maxPrice = parseFloat(c.req.query('max_price_usd') || '100');

  if (!capability) {
    return c.json({ error: 'capability query param required' }, 400);
  }

  const cap = capabilities[capability];
  if (!cap) {
    return c.json({ error: `Unknown capability: ${capability}` }, 400);
  }

  const candidates: ServiceCandidate[] = [];
  for (const [, svc] of serviceStore) {
    if (svc.category === cap.category && svc.price_usd <= maxPrice) {
      candidates.push({
        service_id: svc.service_id,
        category: svc.category,
        endpoint_url: svc.endpoint_url,
        rating_bps: svc.rating_bps || 0,
        price_usd: svc.price_usd,
        latency_p50_ms: svc.latency_p50_ms || 1000,
      });
    }
  }

  candidates.sort((a, b) => scoreService(b) - scoreService(a));

  return c.json({
    capability,
    candidates: candidates.slice(0, 5).map((c) => ({
      service_id: c.service_id,
      endpoint_url: c.endpoint_url,
      price_usd: c.price_usd,
      rating_bps: c.rating_bps,
      score: scoreService(c),
    })),
  });
});

export default app;
