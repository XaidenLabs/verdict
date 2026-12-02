import { Buffer } from "buffer";
import { sha256 } from "@noble/hashes/sha256";

/**
 * Canonical rules objects, matching the JSON shape in
 * docs/04-protocol-spec.md exactly (so the receipt page can recompute the
 * same hash client-side from the same JSON).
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

/**
 * Canonical JSON: keys sorted, no whitespace. Must match byte-for-byte
 * between the Studio (at creation), the on-chain `rules_hash`, and the
 * receipt page's client-side recomputation.
 */
export function canonicalRulesJson(rules: MarketRules): string {
  return JSON.stringify(sortKeysDeep(rules));
}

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

/** sha256 of the canonical JSON, as a hex string. Stored on-chain as [u8; 32]. */
export function rulesHash(rules: MarketRules): Buffer {
  return Buffer.from(sha256(Buffer.from(canonicalRulesJson(rules), "utf8")));
}

export function rulesHashHex(rules: MarketRules): string {
  return rulesHash(rules).toString("hex");
}
