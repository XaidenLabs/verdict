"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { LayoutGrid, CircleDot, Gavel, CheckCircle2 } from "lucide-react";
import { AppShell } from "@/components/dashboard/app-shell";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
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

const STATUS_BADGE: Record<VerdictMarket["status"], "default" | "secondary" | "outline"> = {
  created: "outline",
  priceProposed: "secondary",
  proposed: "secondary",
  voting: "secondary",
  revealing: "secondary",
  finalized: "default",
  settled: "default",
};

const chartConfig = {
  count: { label: "Markets", color: "var(--primary)" },
} satisfies ChartConfig;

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

  const stats = useMemo(() => {
    if (!markets) return null;
    const open = markets.filter((m) => m.status === "created").length;
    const inResolution = markets.filter((m) =>
      ["priceProposed", "proposed", "voting", "revealing"].includes(m.status),
    ).length;
    const settled = markets.filter((m) => m.status === "settled" || m.status === "finalized").length;
    return { total: markets.length, open, inResolution, settled };
  }, [markets]);

  const chartData = useMemo(() => {
    if (!markets) return [];
    const counts: Record<string, number> = {};
    for (const m of markets) counts[STATUS_LABEL[m.status]] = (counts[STATUS_LABEL[m.status]] ?? 0) + 1;
    return Object.entries(counts).map(([status, count]) => ({ status, count }));
  }, [markets]);

  const recentlySettled = useMemo(
    () => (markets ?? []).filter((m) => m.status === "settled").sort((a, b) => Number(b.settledAt - a.settledAt)),
    [markets],
  );

  const STATS = stats
    ? [
        { label: "Total markets", value: stats.total, icon: LayoutGrid },
        { label: "Open", value: stats.open, icon: CircleDot },
        { label: "In resolution", value: stats.inResolution, icon: Gavel },
        { label: "Settled", value: stats.settled, icon: CheckCircle2 },
      ]
    : [];

  return (
    <AppShell
      title="Markets"
      description="Every Verdict market on devnet, read directly from the program — no indexer, no wallet required to browse."
    >
      {error ? (
        <p className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
          Couldn&apos;t reach devnet: {error}
        </p>
      ) : markets === null ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : markets.length === 0 ? (
        <div className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground">
          No markets yet. Create one in{" "}
          <Link href="/studio" className="underline">
            Studio
          </Link>
          .
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {STATS.map((stat) => (
              <Card key={stat.label}>
                <CardHeader className="flex flex-row items-center justify-between">
                  <CardTitle className="text-sm font-medium">{stat.label}</CardTitle>
                  <stat.icon aria-hidden className="size-5 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <p className="text-2xl font-semibold tabular-nums">{stat.value}</p>
                </CardContent>
              </Card>
            ))}
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Markets by status</CardTitle>
              <CardDescription>Live breakdown of every market on devnet right now</CardDescription>
            </CardHeader>
            <CardContent>
              <ChartContainer config={chartConfig} className="h-64 w-full">
                <BarChart data={chartData} margin={{ left: 4, right: 4, top: 8 }} accessibilityLayer>
                  <CartesianGrid vertical={false} strokeDasharray="3 3" />
                  <XAxis dataKey="status" tickLine={false} axisLine={false} tickMargin={8} fontSize={12} />
                  <YAxis tickLine={false} axisLine={false} width={28} allowDecimals={false} />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Bar dataKey="count" fill="var(--color-count)" radius={4} />
                </BarChart>
              </ChartContainer>
            </CardContent>
          </Card>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>All markets</CardTitle>
                <CardDescription>Click through to trade, watch, or act on one</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                {markets.map((m) => {
                  const now = Math.floor(Date.now() / 1000);
                  const end = Number(m.endTs);
                  const progress =
                    m.status === "settled" || m.status === "finalized"
                      ? 100
                      : Math.max(0, Math.min(100, (now / end) * 100 || 0));
                  return (
                    <Link
                      key={m.marketId.toString()}
                      href={`/markets/${m.marketId}`}
                      className="flex flex-col gap-2 rounded-lg border p-3 transition-colors hover:bg-accent"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-medium">
                          Market #{m.marketId.toString()} · {m.kind === "price" ? "Price" : "Optimistic"}
                        </span>
                        <Badge variant={STATUS_BADGE[m.status]}>{STATUS_LABEL[m.status]}</Badge>
                      </div>
                      <Progress value={progress} aria-label="Time to expiry" />
                    </Link>
                  );
                })}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Recently settled</CardTitle>
                <CardDescription>Real outcomes, with a public receipt for each one</CardDescription>
              </CardHeader>
              <CardContent>
                {recentlySettled.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Nothing has settled yet.</p>
                ) : (
                  <ol className="flex flex-col gap-4">
                    {recentlySettled.map((m) => (
                      <li key={m.marketId.toString()} className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <p className="text-sm leading-snug">
                            <span className="font-medium">Market #{m.marketId.toString()}</span>{" "}
                            <span className="text-muted-foreground">
                              settled {m.finalOutcome.toUpperCase()}
                            </span>
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {new Date(Number(m.settledAt) * 1000).toLocaleString()}
                          </p>
                        </div>
                        <Link
                          href={`/receipt/${m.marketId}`}
                          className="shrink-0 text-xs font-medium text-primary underline-offset-4 hover:underline"
                        >
                          Receipt →
                        </Link>
                      </li>
                    ))}
                  </ol>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </AppShell>
  );
}
