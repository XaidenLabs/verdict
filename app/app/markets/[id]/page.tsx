import { SiteHeader } from "@/components/site-header";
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
    <div className="flex flex-1 flex-col bg-background">
      <SiteHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 px-6 pt-28 pb-24 sm:px-8">
        <h1 className="text-3xl font-semibold tracking-tight">Market #{id}</h1>
        <p className="mt-2 max-w-xl text-muted-foreground">
          Trade on pm-AMM, watch the resolution timeline, and act on whichever
          step is next - all read directly from the account, live.
        </p>
        <div className="mt-10">
          {marketId >= 0n ? (
            <MarketDetail marketId={marketId} />
          ) : (
            <p className="text-sm text-destructive">Invalid market id.</p>
          )}
        </div>
      </main>
    </div>
  );
}
