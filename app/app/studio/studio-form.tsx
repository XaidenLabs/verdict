"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { canonicalRulesJson, rulesHashHex, type MarketRules } from "@/lib/rules";

type Kind = "price" | "optimistic";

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

  const endTs = Math.floor(new Date(endTsLocal).getTime() / 1000);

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

  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <div className="flex flex-col gap-6">
        <div className="flex gap-2">
          {(["price", "optimistic"] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setKind(k)}
              className={`rounded-full border px-4 py-1.5 text-sm font-medium transition-colors ${
                kind === k
                  ? "border-foreground bg-foreground text-background"
                  : "border-border text-muted-foreground hover:bg-accent"
              }`}
            >
              {k === "price" ? "Price question" : "Optimistic / anything else"}
            </button>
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

        <Button disabled className="w-fit">
          Create market — waiting on create_price_market (not deployed yet)
        </Button>
      </div>

      <div className="flex flex-col gap-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
            Canonical rules (what gets hashed)
          </p>
          <pre className="mt-2 max-h-80 overflow-auto rounded-xl border border-border bg-card p-4 text-xs leading-5">
            {JSON.stringify(JSON.parse(json), null, 2)}
          </pre>
        </div>
        <div>
          <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
            rules_hash (sha256, committed on-chain)
          </p>
          <p className="mt-2 break-all rounded-xl border border-border bg-card p-4 font-mono text-xs">
            {hash ?? "computing…"}
          </p>
        </div>
      </div>
    </div>
  );
}
