"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useWallet } from "@solana/wallet-adapter-react";
import { BTC_USD_FEED_ID, MOCK_USDC_MINT_DEVNET, SOL_USD_FEED_ID } from "@verdict-protocol/sdk";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { WalletButton } from "@/components/wallet-button";
import { useVerdict } from "@/lib/use-verdict";
import { canonicalRulesJson, rulesHashHex, type MarketRules } from "@/lib/rules";

type Kind = "price" | "optimistic";

/** pm-AMM authority's rent for market + yes/no mints + vault + 2 Metaplex
 * metadata accounts (CLAUDE.md: "budget ~0.05 SOL; measure in tests"). */
const RESOLVER_RENT_LAMPORTS = 60_000_000n;
/** Threshold is stored as an integer at this exponent (cents), independent
 * of whatever exponent the Pyth price update happens to report at -
 * `finalize_price` rescales the evidence to match before comparing. */
const THRESHOLD_EXPO = -2;

function defaultEndTs(): string {
  const d = new Date(Date.now() + 24 * 3600 * 1000);
  d.setSeconds(0, 0);
  return d.toISOString().slice(0, 16);
}

function Label({ htmlFor, children }: { htmlFor: string; children: React.ReactNode }) {
  return (
    <label
      htmlFor={htmlFor}
      style={{ display: "block", fontSize: "0.78rem", color: "var(--vd-text-muted)", marginBottom: "0.3rem" }}
    >
      {children}
    </label>
  );
}

export function StudioForm() {
  const [kind, setKind] = useState<Kind>("price");
  const [question, setQuestion] = useState("Will SOL be above $200 at expiry?");
  const [endTsLocal, setEndTsLocal] = useState("");

  useEffect(() => {
    setEndTsLocal((current) => current || defaultEndTs());
  }, []);

  // Price fields
  const [feedId, setFeedId] = useState("SOL/USD");
  const [comparator, setComparator] = useState<"gt" | "gte" | "lt" | "lte">("gt");
  const [threshold, setThreshold] = useState("200.00");
  const [maxDelaySecs, setMaxDelaySecs] = useState(60);
  const [maxConfBps, setMaxConfBps] = useState(50);

  // Optimistic fields
  const [resolutionSource, setResolutionSource] = useState(
    "Official race results published by the event organizer.",
  );
  const [edgeCases, setEdgeCases] = useState(
    "If the event is cancelled or postponed past the window, the market voids and resolves NO.",
  );

  const [fallback, setFallback] = useState(
    "No valid evidence by end_ts + max_delay_secs -> escalates to the optimistic path.",
  );

  const [hash, setHash] = useState<string | null>(null);

  const { connected } = useWallet();
  const verdict = useVerdict();
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const endTs = Math.floor(new Date(endTsLocal).getTime() / 1000);
  const nameBytes = new TextEncoder().encode(question).length;
  const nameValid = nameBytes > 0 && nameBytes <= 64;
  const feedSupported = feedId === "SOL/USD" || feedId === "BTC/USD";
  const feedIdBytes = feedId === "SOL/USD" ? SOL_USD_FEED_ID : BTC_USD_FEED_ID;

  const rules: MarketRules =
    kind === "price"
      ? {
          version: 1,
          question,
          kind: "price",
          feed_id: feedId,
          comparator,
          threshold,
          observation: `first Pyth update with publish_time >= end_ts`,
          end_ts: endTs,
          max_delay_secs: maxDelaySecs,
          max_conf_bps: maxConfBps,
          fallback,
        }
      : {
          version: 1,
          question,
          kind: "optimistic",
          resolution_source: resolutionSource,
          edge_cases: edgeCases,
          end_ts: endTs,
          fallback,
        };

  const json = canonicalRulesJson(rules);

  useEffect(() => {
    let cancelled = false;
    rulesHashHex(rules).then((h) => {
      if (!cancelled) setHash(h);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [json]);

  async function createMarket() {
    if (!verdict || !hash) return;
    setCreating(true);
    setCreateError(null);
    try {
      const rulesHash = Buffer.from(hash, "hex");
      const result =
        kind === "price"
          ? await verdict.createPriceMarket({
              creator: verdict.wallet.publicKey,
              collateralMint: MOCK_USDC_MINT_DEVNET,
              endTs: BigInt(endTs),
              name: question,
              feedId: feedIdBytes,
              comparator,
              threshold: BigInt(Math.round(parseFloat(threshold) * 100)),
              thresholdExpo: THRESHOLD_EXPO,
              maxConfBps,
              maxDelaySecs: BigInt(maxDelaySecs),
              rulesHash,
              resolverRentLamports: RESOLVER_RENT_LAMPORTS,
            })
          : await verdict.createOptimisticMarket({
              creator: verdict.wallet.publicKey,
              collateralMint: MOCK_USDC_MINT_DEVNET,
              endTs: BigInt(endTs),
              name: question,
              rulesHash,
              resolverRentLamports: RESOLVER_RENT_LAMPORTS,
            });
      router.push(`/markets/${result.marketId}`);
    } catch (e) {
      setCreateError(e instanceof Error ? e.message : String(e));
    } finally {
      setCreating(false);
    }
  }

  const canCreate =
    nameValid && (kind === "optimistic" || feedSupported) && connected && !creating;

  return (
    <div style={{ display: "grid", gap: "2rem", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))" }}>
      <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
        <div style={{ display: "flex", gap: "0.5rem" }}>
          {(["price", "optimistic"] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setKind(k)}
              className={`vd-segment ${kind === k ? "vd-segment-active" : ""}`}
            >
              {k === "price" ? "Price question" : "Optimistic / anything else"}
            </button>
          ))}
        </div>

        <div>
          <Label htmlFor="question">Question</Label>
          <Textarea
            id="question"
            className="vd-input"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            rows={2}
          />
        </div>

        <div>
          <Label htmlFor="end_ts">Expires</Label>
          <Input
            id="end_ts"
            className="vd-input"
            type="datetime-local"
            value={endTsLocal}
            onChange={(e) => setEndTsLocal(e.target.value)}
          />
        </div>

        {kind === "price" ? (
          <>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
              <div>
                <Label htmlFor="feed">Pyth feed</Label>
                <Select value={feedId} onValueChange={setFeedId}>
                  <SelectTrigger id="feed" className="vd-input w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="SOL/USD">SOL/USD</SelectItem>
                    <SelectItem value="BTC/USD">BTC/USD</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="comparator">Comparator</Label>
                <Select value={comparator} onValueChange={(v) => setComparator(v as typeof comparator)}>
                  <SelectTrigger id="comparator" className="vd-input w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="gt">Greater than</SelectItem>
                    <SelectItem value="gte">Greater than or equal</SelectItem>
                    <SelectItem value="lt">Less than</SelectItem>
                    <SelectItem value="lte">Less than or equal</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div>
              <Label htmlFor="threshold">Threshold ($)</Label>
              <Input
                id="threshold"
                className="vd-input"
                value={threshold}
                onChange={(e) => setThreshold(e.target.value)}
                inputMode="decimal"
              />
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
              <div>
                <Label htmlFor="max_delay">Max delay (secs)</Label>
                <Input
                  id="max_delay"
                  className="vd-input"
                  type="number"
                  value={maxDelaySecs}
                  onChange={(e) => setMaxDelaySecs(Number(e.target.value))}
                  min={10}
                  max={3600}
                />
              </div>
              <div>
                <Label htmlFor="max_conf">Max conf (bps)</Label>
                <Input
                  id="max_conf"
                  className="vd-input"
                  type="number"
                  value={maxConfBps}
                  onChange={(e) => setMaxConfBps(Number(e.target.value))}
                  min={1}
                  max={1000}
                />
              </div>
            </div>
          </>
        ) : (
          <>
            <div>
              <Label htmlFor="source">Resolution source</Label>
              <Textarea
                id="source"
                className="vd-input"
                value={resolutionSource}
                onChange={(e) => setResolutionSource(e.target.value)}
                rows={2}
              />
            </div>
            <div>
              <Label htmlFor="edge_cases">Edge cases</Label>
              <Textarea
                id="edge_cases"
                className="vd-input"
                value={edgeCases}
                onChange={(e) => setEdgeCases(e.target.value)}
                rows={3}
              />
            </div>
          </>
        )}

        <div>
          <Label htmlFor="fallback">Fallback</Label>
          <Textarea
            id="fallback"
            className="vd-input"
            value={fallback}
            onChange={(e) => setFallback(e.target.value)}
            rows={2}
          />
        </div>

        {!nameValid && (
          <p style={{ fontSize: "0.78rem", color: "#f87171" }}>
            Question must be 1–64 bytes when UTF-8 encoded ({nameBytes}/64).
          </p>
        )}

        <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
          {connected ? (
            <button
              type="button"
              className="vd-btn vd-btn-primary"
              disabled={!canCreate}
              onClick={createMarket}
            >
              {creating ? "Creating…" : "Create market"}
            </button>
          ) : (
            <>
              <p style={{ fontSize: "0.85rem", color: "var(--vd-text-muted)" }}>Connect a wallet to create.</p>
              <WalletButton />
            </>
          )}
        </div>
        {createError && <p style={{ fontSize: "0.78rem", color: "#f87171" }}>{createError}</p>}
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
        <div>
          <p className="vd-section-label">Canonical rules (what gets hashed)</p>
          <pre className="vd-codeblock" style={{ maxHeight: "20rem" }}>
            {JSON.stringify(JSON.parse(json), null, 2)}
          </pre>
        </div>
        <div>
          <p className="vd-section-label">rules_hash (sha256, committed on-chain)</p>
          <p className="vd-codeblock" style={{ wordBreak: "break-all" }}>
            {hash ?? "computing…"}
          </p>
        </div>
      </div>
    </div>
  );
}
