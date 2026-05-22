export const CATEGORIES = [
  'signal-feed',
  'contract-deploy',
  'audit',
  'identity-lookup',
  'fact-check',
  'yield-optimizer',
  'prediction-market',
  'portfolio-guardian',
  'data-feed',
  'llm-service',
  'compute',
] as const;

export type Category = (typeof CATEGORIES)[number];

export function isValidCategory(cat: string): cat is Category {
  return CATEGORIES.includes(cat as Category);
}
