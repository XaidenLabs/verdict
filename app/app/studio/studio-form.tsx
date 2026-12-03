"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useWallet } from "@solana/wallet-adapter-react";
import { BTC_USD_FEED_ID, MOCK_USDC_MINT_DEVNET, SOL_USD_FEED_ID } from "@verdict-protocol/sdk";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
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
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Rules</CardTitle>
          <CardDescription>What this market is, and exactly how it resolves.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          <div className="flex gap-2">
            {(["price", "optimistic"] as const).map((k) => (
              <Button
                key={k}
                type="button"
                variant={kind === k ? "default" : "outline"}
                size="sm"
                className="rounded-full"
                onClick={() => setKind(k)}
              >
                {k === "price" ? "Price question" : "Optimistic / anything else"}
              </Button>
            ))}
          </div>

          <div className="grid gap-2">
            <Label htmlFor="question">Question</Label>
            <Textarea
              id="question"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              rows={2}
            />
          </div>

          <div className="grid gap-2">
            <Label htmlFor="end_ts">Expires</Label>
            <Input
              id="end_ts"
              type="datetime-local"
              value={endTsLocal}
              onChange={(e) => setEndTsLocal(e.target.value)}
            />
          </div>

          {kind === "price" ? (
            <>
              <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-2">
                  <Label htmlFor="feed">Pyth feed</Label>
                  <Select value={feedId} onValueChange={setFeedId}>
                    <SelectTrigger id="feed" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="SOL/USD">SOL/USD</SelectItem>
                      <SelectItem value="BTC/USD">BTC/USD</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="comparator">Comparator</Label>
                  <Select value={comparator} onValueChange={(v) => setComparator(v as typeof comparator)}>
                    <SelectTrigger id="comparator" className="w-full">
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

              <div className="grid gap-2">
                <Label htmlFor="threshold">Threshold ($)</Label>
                <Input
                  id="threshold"
                  value={threshold}
                  onChange={(e) => setThreshold(e.target.value)}
                  inputMode="decimal"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-2">
                  <Label htmlFor="max_delay">Max delay (secs)</Label>
                  <Input
                    id="max_delay"
                    type="number"
                    value={maxDelaySecs}
                    onChange={(e) => setMaxDelaySecs(Number(e.target.value))}
                    min={10}
                    max={3600}
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="max_conf">Max conf (bps)</Label>
                  <Input
                    id="max_conf"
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
              <div className="grid gap-2">
                <Label htmlFor="source">Resolution source</Label>
                <Textarea
                  id="source"
                  value={resolutionSource}
                  onChange={(e) => setResolutionSource(e.target.value)}
                  rows={2}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="edge_cases">Edge cases</Label>
                <Textarea
                  id="edge_cases"
                  value={edgeCases}
                  onChange={(e) => setEdgeCases(e.target.value)}
                  rows={3}
                />
              </div>
            </>
          )}

          <div className="grid gap-2">
            <Label htmlFor="fallback">Fallback</Label>
            <Textarea
              id="fallback"
              value={fallback}
              onChange={(e) => setFallback(e.target.value)}
              rows={2}
            />
          </div>

          {!nameValid && (
            <p className="text-xs text-destructive">
              Question must be 1–64 bytes when UTF-8 encoded ({nameBytes}/64).
            </p>
          )}

          <div className="flex items-center gap-3">
            {connected ? (
              <Button disabled={!canCreate} onClick={createMarket} className="w-fit">
                {creating ? "Creating…" : "Create market"}
              </Button>
            ) : (
              <>
                <p className="text-sm text-muted-foreground">Connect a wallet to create.</p>
                <WalletButton />
              </>
            )}
          </div>
          {createError && <p className="text-xs text-destructive">{createError}</p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Canonical rules</CardTitle>
          <CardDescription>What gets hashed — updates as you type</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <pre className="max-h-80 overflow-auto rounded-lg border bg-muted/40 p-4 text-xs leading-5">
            {JSON.stringify(JSON.parse(json), null, 2)}
          </pre>
          <div>
            <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
              rules_hash (sha256, committed on-chain)
            </p>
            <p className="mt-2 break-all rounded-lg border bg-muted/40 p-3 font-mono text-xs">
              {hash ?? "computing…"}
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
