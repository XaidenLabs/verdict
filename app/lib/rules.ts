/**
 * Mirrors sdk/src/rules.ts exactly (same types, same canonical JSON
 * algorithm) so a hash computed here in the browser matches the one the SDK
 * computes server-side and the one the program commits on-chain. The only
 * difference is the hash primitive: the SDK uses node:crypto, this uses
 * SubtleCrypto, since Market Studio runs client-side.
 */
export interface PriceRules {
  version: 1;
  question: string;
  kind: "price";
  feed_id: string;
  comparator: "gt" | "gte" | "lt" | "lte";
  threshold: string;
  observation: string;
  end_ts: number;
  max_delay_secs: number;
  max_conf_bps: number;
  fallback: string;
}

export interface OptimisticRules {
  version: 1;
  question: string;
  kind: "optimistic";
  resolution_source: string;
  edge_cases: string;
  end_ts: number;
  fallback: string;
}

export type MarketRules = PriceRules | OptimisticRules;

function sortKeysDeep(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortKeysDeep);
  }
  if (value !== null && typeof value === "object") {
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      sorted[key] = sortKeysDeep((value as Record<string, unknown>)[key]);
    }
    return sorted;
  }
  return value;
}

export function canonicalRulesJson(rules: MarketRules): string {
  return JSON.stringify(sortKeysDeep(rules));
}

export async function rulesHashHex(rules: MarketRules): Promise<string> {
  const bytes = new TextEncoder().encode(canonicalRulesJson(rules));
  const digest = await crypto.subtle.digest("SHA-256", bytes as BufferSource);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
