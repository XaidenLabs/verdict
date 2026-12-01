import { Placeholder } from "../_components/placeholder";

export default function MarketsPage() {
  return (
    <Placeholder
      title="Markets"
      purpose="List with status chips: Open, Awaiting evidence, Proposed, Disputed, Voting, Finalized, Settled."
      nextStep="waiting on getProgramAccounts indexing once Verdict markets exist on devnet."
    />
  );
}
