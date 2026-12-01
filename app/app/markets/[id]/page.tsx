import { Placeholder } from "../../_components/placeholder";

export const instant = false;

export default async function MarketPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <Placeholder
      title={`Market ${id}`}
      purpose="Trade (pm-AMM swap), LP, rules card, live resolution timeline, actions (submit evidence, propose, dispute, finalize, settle, claim)."
      nextStep="waiting on Verdict + pm-AMM IDLs."
    />
  );
}
