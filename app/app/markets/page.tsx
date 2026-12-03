"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { DashboardShell } from "@/components/dashboard/shell";
import { readOnlyVerdictClient } from "@/lib/verdict-client";
import type { VerdictMarket } from "@verdict-protocol/sdk";

const STATUS_LABEL: Record<VerdictMarket["status"], string> = {
  created: "Open",
  priceProposed: "Awaiting challenge",
  proposed: "Proposed",
  voting: "Voting",
  revealing: "Revealing",
  finalized: "Finalized",
  settled: "Settled",
};

function StatusChip({ status }: { status: VerdictMarket["status"] }) {
  const tone =
    status === "settled"
      ? "vd-pill-success"
      : status === "voting" || status === "revealing"
        ? "vd-pill-warning"
        : "vd-pill-neutral";
  return <span className={`vd-pill ${tone}`}>{STATUS_LABEL[status]}</span>;
}

export default function MarketsPage() {
  const [markets, setMarkets] = useState<VerdictMarket[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    readOnlyVerdictClient()
      .listMarkets()
      .then((m) => {
        if (!cancelled) setMarkets(m.sort((a, b) => Number(b.marketId - a.marketId)));
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <DashboardShell
      title="Markets"
      subtitle="Every Verdict market on devnet, read directly from the program — no indexer, no wallet required to browse."
    >
      {error ? (
        <p className="vd-docs-warning">Couldn&apos;t reach devnet: {error}</p>
      ) : markets === null ? (
        <p style={{ color: "var(--vd-text-muted)", fontSize: "0.9rem" }}>Loading…</p>
      ) : markets.length === 0 ? (
        <div className="vd-docs-card">
          <p style={{ color: "var(--vd-text-muted)", fontSize: "0.9rem" }}>
            No markets yet. Create one in{" "}
            <Link href="/studio" style={{ color: "var(--vd-brand-light)", textDecoration: "underline" }}>
              Studio
            </Link>
            .
          </p>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
          {markets.map((m) => (
            <Link
              key={m.marketId.toString()}
              href={`/markets/${m.marketId}`}
              className="vd-docs-card"
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "1rem",
                textDecoration: "none",
              }}
            >
              <div>
                <p style={{ fontWeight: 600, color: "white", fontSize: "0.95rem" }}>
                  Market #{m.marketId.toString()}
                </p>
                <p style={{ fontSize: "0.78rem", color: "var(--vd-text-muted)", marginTop: "0.2rem" }}>
                  {m.kind === "price" ? "Price question" : "Optimistic"} ·{" "}
                  {m.pmMarket.toBase58().slice(0, 8)}…
                </p>
              </div>
              <StatusChip status={m.status} />
            </Link>
          ))}
        </div>
      )}
    </DashboardShell>
  );
}
