import { z } from 'zod';

export const ServiceSchema = z.object({
  service_id: z.string().regex(/^0x[a-fA-F0-9]{64}$/),
  provider: z.string().regex(/^0x[a-fA-F0-9]{40}$/),
  provider_name: z.string(),
  category: z.string(),
  endpoint_url: z.string(),
  pricing_model: z.enum(['per_call', 'subscription', 'volume_tier']),
  price_usd: z.number(),
  x402_supported: z.boolean(),
  registered_at: z.number().int(),
  rating_bps: z.number().int().min(0).max(10000),
  total_calls: z.number().int(),
});
export type Service = z.infer<typeof ServiceSchema>;

export const RoutingRequestSchema = z.object({
  capability: z.string(),
  params: z.record(z.any()),
  max_price_usd: z.number(),
  requester_agent: z.string(),
});
export type RoutingRequest = z.infer<typeof RoutingRequestSchema>;

export const CallLedgerEntrySchema = z.object({
  call_id: z.string(),
  service_id: z.string(),
  requester: z.string(),
  timestamp: z.number().int(),
  amount_paid_usd: z.number(),
  success: z.boolean(),
  latency_ms: z.number().int(),
});
export type CallLedgerEntry = z.infer<typeof CallLedgerEntrySchema>;
