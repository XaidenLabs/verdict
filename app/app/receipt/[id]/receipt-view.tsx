"use client";

import { useEffect, useState } from "react";
import { PublicKey } from "@solana/web3.js";
import type { VerdictMarket } from "@verdict-protocol/sdk";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { readOnlyVerdictClient } from "@/lib/verdict-client";

function fmtTs(ts: bigint): string {
  return ts === 0n ? "Not yet" : new Date(Number(ts) * 1000).toLocaleString();
}

function explorerLink(address: string): string {
  return `https://explorer.solana.com/address/${address}?cluster=devnet`;
}

async function sha256Hex(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", bytes as BufferSource);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/** Sorts object keys recursively, matching sdk/src/rules.ts canonicalRulesJson exactly. */
function sortKeysDeep(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeysDeep);
  if (value !== null && typeof value === "object") {
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      sorted[key] = sortKeysDeep((value as Record<string, unknown>)[key]);
    }
    return sorted;
  }
  return value;
}

export function ReceiptView({ marketId }: { marketId: bigint }) {
  const [market, setMarket] = useState<VerdictMarket | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rulesInput, setRulesInput] = useState("");
  const [verification, setVerification] = useState<"idle" | "match" | "mismatch" | "invalid-json">("idle");

  useEffect(() => {
    readOnlyVerdictClient()
      .getReceipt(marketId)
      .then(setMarket)
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, [marketId]);

  async function verify() {
    if (!market) return;
    try {
      const parsed = JSON.parse(rulesInput);
      const canonical = JSON.stringify(sortKeysDeep(parsed));
      const hex = await sha256Hex(canonical);
      setVerification(hex === market.rulesHash.toString("hex") ? "match" : "mismatch");
    } catch {
      setVerification("invalid-json");
    }
  }

  if (error) {
    return (
      <p className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
        Couldn&apos;t reach devnet: {error}
      </p>
    );
  }
  if (!market) {
    return (
      <Card>
        <CardContent className="pt-6 text-sm text-muted-foreground">
          Market #{marketId.toString()} doesn&apos;t exist on devnet in this environment.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle>Settlement</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
            <dt className="text-muted-foreground">Status</dt>
            <dd>{market.status}</dd>
            <dt className="text-muted-foreground">Final outcome</dt>
            <dd className="font-semibold">
              {market.status === "finalized" || market.status === "settled"
                ? market.finalOutcome.toUpperCase()
                : "not decided yet"}
            </dd>
            <dt className="text-muted-foreground">Finalized</dt>
            <dd>{fmtTs(market.finalizedAt)}</dd>
            <dt className="text-muted-foreground">Settled</dt>
            <dd>{fmtTs(market.settledAt)}</dd>
            <dt className="text-muted-foreground">pm-AMM market</dt>
            <dd>
              <a href={explorerLink(market.pmMarket.toBase58())} target="_blank" rel="noopener noreferrer" className="underline">
                {market.pmMarket.toBase58()}
              </a>
            </dd>
          </dl>
        </CardContent>
      </Card>

      {market.kind === "price" ? (
        <Card>
          <CardHeader>
            <CardTitle>Price evidence</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
              <dt className="text-muted-foreground">Rule</dt>
              <dd>
                {market.comparator} {market.threshold.toString()} (×10^{market.thresholdExpo})
              </dd>
              <dt className="text-muted-foreground">Observed price</dt>
              <dd>
                {market.evidencePrice.toString()} (×10^{market.evidenceExpo}), conf ±
                {market.evidenceConf.toString()}
              </dd>
              <dt className="text-muted-foreground">Publish time</dt>
              <dd>{fmtTs(market.evidencePublishTime)}</dd>
              <dt className="text-muted-foreground">Submitted by</dt>
              <dd className="break-all font-mono text-xs">{market.evidenceSubmitter.toBase58()}</dd>
            </dl>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Optimistic / jury path</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
              <dt className="text-muted-foreground">Proposer</dt>
              <dd className="break-all font-mono text-xs">{market.proposer.toBase58()}</dd>
              <dt className="text-muted-foreground">Proposed outcome</dt>
              <dd>{market.proposedOutcome.toUpperCase()}</dd>
              {!market.disputer.equals(PublicKey.default) && (
                <>
                  <dt className="text-muted-foreground">Disputer</dt>
                  <dd className="break-all font-mono text-xs">{market.disputer.toBase58()}</dd>
                  <dt className="text-muted-foreground">Jury votes</dt>
                  <dd>
                    {market.yesVotes} YES / {market.noVotes} NO ({market.reveals} revealed of{" "}
                    {market.commits} committed)
                  </dd>
                </>
              )}
            </dl>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Rules hash committed on-chain</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <p className="break-all rounded-lg bg-muted p-3 font-mono text-xs">
            {market.rulesHash.toString("hex")}
          </p>
          <p className="text-xs text-muted-foreground">
            Paste the canonical rules JSON (from when this market was created in
            Studio) to verify it hashes to exactly the value above.
          </p>
          <Textarea
            className="font-mono text-xs"
            rows={6}
            value={rulesInput}
            onChange={(e) => {
              setRulesInput(e.target.value);
              setVerification("idle");
            }}
            placeholder='{"version":1,"question":"...","kind":"price",...}'
          />
          <Button type="button" variant="outline" size="sm" className="w-fit" onClick={verify}>
            Verify
          </Button>
          {verification === "match" && (
            <p className="text-sm text-emerald-600 dark:text-emerald-400">
              ✓ Matches the on-chain rules hash exactly.
            </p>
          )}
          {verification === "mismatch" && (
            <p className="text-sm text-destructive">✗ Does not match - this is not the rules that governed this market.</p>
          )}
          {verification === "invalid-json" && (
            <p className="text-sm text-destructive">That isn&apos;t valid JSON.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
