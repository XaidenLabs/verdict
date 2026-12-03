import { DashboardShell } from "@/components/dashboard/shell";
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
    <DashboardShell
      title={`Receipt — market #${id}`}
      subtitle="Public proof of why this market paid out the way it did. No wallet needed — everything here is read directly from the chain."
    >
      {marketId >= 0n ? (
        <ReceiptView marketId={marketId} />
      ) : (
        <p style={{ color: "#f87171", fontSize: "0.9rem" }}>Invalid market id.</p>
      )}
    </DashboardShell>
  );
}
