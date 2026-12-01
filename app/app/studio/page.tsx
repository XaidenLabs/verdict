import { Placeholder } from "../_components/placeholder";

export default function StudioPage() {
  return (
    <Placeholder
      title="Market Studio"
      purpose="Question → structured rules form → canonical JSON + hash preview → edge-case sandbox (slide expiry price, toggle stale/missing oracle, see outcome) → create."
      nextStep="waiting on Verdict's create_price_market / create_optimistic_market instructions and IDL."
    />
  );
}
