"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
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
      ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
      : status === "voting" || status === "revealing"
        ? "bg-amber-500/10 text-amber-600 dark:text-amber-400"
        : "bg-muted text-muted-foreground";
  return (
    <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${tone}`}>
      {STATUS_LABEL[status]}
    </span>
  );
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
    <div className="flex flex-1 flex-col bg-background">
      <SiteHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 px-6 pt-28 pb-24 sm:px-8">
        <h1 className="text-3xl font-semibold tracking-tight">Markets</h1>
        <p className="mt-2 max-w-xl text-muted-foreground">
          Every Verdict market on devnet, read directly from the program - no
          indexer, no wallet required to browse.
        </p>

        <div className="mt-10">
          {error ? (
            <p className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
              Couldn&apos;t reach devnet: {error}
            </p>
          ) : markets === null ? (
            <p className="text-sm text-muted-foreground">Loading…</p>
          ) : markets.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border p-6 text-sm text-muted-foreground">
              No markets yet. Verdict isn&apos;t deployed to devnet in this
              environment, or none have been created - create one in{" "}
              <Link href="/studio" className="underline">
                Studio
              </Link>
              .
            </p>
          ) : (
            <ul className="divide-y divide-border rounded-xl border border-border">
              {markets.map((m) => (
                <li key={m.marketId.toString()}>
                  <Link
                    href={`/markets/${m.marketId}`}
                    className="flex items-center justify-between gap-4 px-5 py-4 transition-colors hover:bg-accent"
                  >
                    <div>
                      <p className="font-medium">Market #{m.marketId.toString()}</p>
                      <p className="text-xs text-muted-foreground">
                        {m.kind === "price" ? "Price question" : "Optimistic"} ·{" "}
                        {m.pmMarket.toBase58().slice(0, 8)}…
                      </p>
                    </div>
                    <StatusChip status={m.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </main>
    </div>
  );
}
