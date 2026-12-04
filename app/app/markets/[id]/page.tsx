import type { Metadata } from "next";
import { AppShell } from "@/components/dashboard/app-shell";
import { MarketDetail } from "./market-detail";

// This page renders live on-chain state (wallet connection, real-time market
// status) via a client component - it can't be statically prerendered.
export const instant = false;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  return {
    title: `Market #${id}`,
    description: `Live status, resolution timeline, and on-chain data for Verdict market #${id}.`,
  };
}

export default async function MarketPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  let marketId: bigint;
  try {
    marketId = BigInt(id);
  } catch {
    marketId = -1n;
  }

  return (
    <AppShell
      title={`Market #${id}`}
      description="Trade on pm-AMM, watch the resolution timeline, and act on whichever step is next, all read directly from the account, live."
    >
      {marketId >= 0n ? (
        <MarketDetail marketId={marketId} />
      ) : (
        <p className="text-sm text-destructive">Invalid market id.</p>
      )}
    </AppShell>
  );
}
