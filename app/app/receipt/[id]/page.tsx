import { SiteHeader } from "@/components/site-header";
import { ReceiptView } from "./receipt-view";

// Reads live on-chain state client-side - can't be statically prerendered.
export const instant = false;

export default async function ReceiptPage({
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
      <main className="mx-auto w-full max-w-3xl flex-1 px-6 pt-28 pb-24 sm:px-8">
        <h1 className="text-3xl font-semibold tracking-tight">Receipt — market #{id}</h1>
        <p className="mt-2 max-w-xl text-muted-foreground">
          Public proof of why this market paid out the way it did. No wallet
          needed - everything here is read directly from the chain.
        </p>
        <div className="mt-10">
          {marketId >= 0n ? (
            <ReceiptView marketId={marketId} />
          ) : (
            <p className="text-sm text-destructive">Invalid market id.</p>
          )}
        </div>
      </main>
    </div>
  );
}
