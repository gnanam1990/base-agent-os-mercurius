/** EAS deployment addresses on Base mainnet (chainId 8453). */
export const EAS_BASE_ADDRESS = '0x4200000000000000000000000000000000000021' as const;
export const EAS_SCHEMA_REGISTRY_BASE = '0x4200000000000000000000000000000000000020' as const;

/** Mercurius's primary EAS schema string for service registrations. */
export const PRIMARY_SCHEMA = 'address provider,string provider_name,string category,string endpoint_url,uint8 pricing_model,uint256 price_usd,bool x402_supported' as const;

/** EAS schema for service ratings. */
export const RATING_SCHEMA = 'bytes32 service_id,address rater,uint16 rating_bps,string review' as const;
