import { Placeholder } from "../../_components/placeholder";

export const instant = false;

export default async function ReceiptPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <Placeholder
      title={`Receipt — market ${id}`}
      purpose="Public proof: rules JSON + recomputed hash, evidence (Pyth price, publish time, conf), proposal/dispute/votes, all tx links to explorer. Must work with no wallet connected."
      nextStep="waiting on settlement data; see sdk/src/rules.ts for the hash recomputation this page will call."
    />
  );
}
