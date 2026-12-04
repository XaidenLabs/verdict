import type { Metadata } from "next";
import { AppShell } from "@/components/dashboard/app-shell";
import { ReceiptView } from "./receipt-view";

// Reads live on-chain state client-side - can't be statically prerendered.
export const instant = false;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  return {
    title: `Receipt: market #${id}`,
    description: `Public, on-chain proof of why Verdict market #${id} paid out the way it did. No wallet required.`,
  };
}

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
    <AppShell
      title={`Receipt: market #${id}`}
      description="Public proof of why this market paid out the way it did. No wallet needed; everything here is read directly from the chain."
    >
      {marketId >= 0n ? (
        <ReceiptView marketId={marketId} />
      ) : (
        <p className="text-sm text-destructive">Invalid market id.</p>
      )}
    </AppShell>
  );
}
