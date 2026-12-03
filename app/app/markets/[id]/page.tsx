import { DashboardShell } from "@/components/dashboard/shell";
import { MarketDetail } from "./market-detail";

// This page renders live on-chain state (wallet connection, real-time market
// status) via a client component - it can't be statically prerendered.
export const instant = false;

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
    <DashboardShell
      title={`Market #${id}`}
      subtitle="Trade on pm-AMM, watch the resolution timeline, and act on whichever step is next — all read directly from the account, live."
    >
      {marketId >= 0n ? (
        <MarketDetail marketId={marketId} />
      ) : (
        <p style={{ color: "#f87171", fontSize: "0.9rem" }}>Invalid market id.</p>
      )}
    </DashboardShell>
  );
}
