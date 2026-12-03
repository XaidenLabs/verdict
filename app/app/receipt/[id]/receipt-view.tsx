"use client";

import { useEffect, useState } from "react";
import { PublicKey } from "@solana/web3.js";
import type { VerdictMarket } from "@verdict-protocol/sdk";
import { Textarea } from "@/components/ui/textarea";
import { readOnlyVerdictClient } from "@/lib/verdict-client";

function fmtTs(ts: bigint): string {
  return ts === 0n ? "—" : new Date(Number(ts) * 1000).toLocaleString();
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
    return <p className="vd-docs-warning">Couldn&apos;t reach devnet: {error}</p>;
  }
  if (!market) {
    return (
      <div className="vd-docs-card">
        <p style={{ color: "var(--vd-text-muted)", fontSize: "0.9rem" }}>
          Market #{marketId.toString()} doesn&apos;t exist on devnet in this environment.
        </p>
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
      <div className="vd-docs-card">
        <p className="vd-section-label">Settlement</p>
        <dl className="vd-dl">
          <dt>Status</dt>
          <dd>{market.status}</dd>
          <dt>Final outcome</dt>
          <dd style={{ fontWeight: 600 }}>
            {market.status === "finalized" || market.status === "settled"
              ? market.finalOutcome.toUpperCase()
              : "not decided yet"}
          </dd>
          <dt>Finalized</dt>
          <dd>{fmtTs(market.finalizedAt)}</dd>
          <dt>Settled</dt>
          <dd>{fmtTs(market.settledAt)}</dd>
          <dt>pm-AMM market</dt>
          <dd>
            <a
              href={explorerLink(market.pmMarket.toBase58())}
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: "var(--vd-brand-light)", textDecoration: "underline" }}
            >
              {market.pmMarket.toBase58()}
            </a>
          </dd>
        </dl>
      </div>

      {market.kind === "price" ? (
        <div className="vd-docs-card">
          <p className="vd-section-label">Price evidence</p>
          <dl className="vd-dl">
            <dt>Rule</dt>
            <dd>
              {market.comparator} {market.threshold.toString()} (×10^{market.thresholdExpo})
            </dd>
            <dt>Observed price</dt>
            <dd>
              {market.evidencePrice.toString()} (×10^{market.evidenceExpo}), conf ±
              {market.evidenceConf.toString()}
            </dd>
            <dt>Publish time</dt>
            <dd>{fmtTs(market.evidencePublishTime)}</dd>
            <dt>Submitted by</dt>
            <dd style={{ wordBreak: "break-all", fontFamily: "Fira Code, monospace", fontSize: "0.72rem" }}>
              {market.evidenceSubmitter.toBase58()}
            </dd>
          </dl>
        </div>
      ) : (
        <div className="vd-docs-card">
          <p className="vd-section-label">Optimistic / jury path</p>
          <dl className="vd-dl">
            <dt>Proposer</dt>
            <dd style={{ wordBreak: "break-all", fontFamily: "Fira Code, monospace", fontSize: "0.72rem" }}>
              {market.proposer.toBase58()}
            </dd>
            <dt>Proposed outcome</dt>
            <dd>{market.proposedOutcome.toUpperCase()}</dd>
            {!market.disputer.equals(PublicKey.default) && (
              <>
                <dt>Disputer</dt>
                <dd style={{ wordBreak: "break-all", fontFamily: "Fira Code, monospace", fontSize: "0.72rem" }}>
                  {market.disputer.toBase58()}
                </dd>
                <dt>Jury votes</dt>
                <dd>
                  {market.yesVotes} YES / {market.noVotes} NO ({market.reveals} revealed of{" "}
                  {market.commits} committed)
                </dd>
              </>
            )}
          </dl>
        </div>
      )}

      <div className="vd-docs-card">
        <p className="vd-section-label">Rules hash committed on-chain</p>
        <p className="vd-codeblock" style={{ wordBreak: "break-all" }}>
          {market.rulesHash.toString("hex")}
        </p>
        <p style={{ marginTop: "1rem", fontSize: "0.78rem", color: "var(--vd-text-muted)" }}>
          Paste the canonical rules JSON (from when this market was created in
          Studio) to verify it hashes to exactly the value above.
        </p>
        <Textarea
          className="vd-input"
          style={{ marginTop: "0.5rem", fontFamily: "Fira Code, monospace", fontSize: "0.78rem" }}
          rows={6}
          value={rulesInput}
          onChange={(e) => {
            setRulesInput(e.target.value);
            setVerification("idle");
          }}
          placeholder='{"version":1,"question":"...","kind":"price",...}'
        />
        <button type="button" onClick={verify} className="vd-btn vd-btn-secondary" style={{ marginTop: "0.75rem" }}>
          Verify
        </button>
        {verification === "match" && (
          <p style={{ marginTop: "0.5rem", fontSize: "0.85rem", color: "#4ade80" }}>
            ✓ Matches the on-chain rules hash exactly.
          </p>
        )}
        {verification === "mismatch" && (
          <p style={{ marginTop: "0.5rem", fontSize: "0.85rem", color: "#f87171" }}>
            ✗ Does not match — this is not the rules that governed this market.
          </p>
        )}
        {verification === "invalid-json" && (
          <p style={{ marginTop: "0.5rem", fontSize: "0.85rem", color: "#f87171" }}>That isn&apos;t valid JSON.</p>
        )}
      </div>
    </div>
  );
}
