import { AppShell } from "@/components/dashboard/app-shell";
import { JurorPanel } from "./juror-panel";

export default function JuryPage() {
  return (
    <AppShell
      title="Jury"
      description="Register, stake, and vote one person, one vote on disputed markets — commit now, reveal once the window opens."
    >
      <JurorPanel />
    </AppShell>
  );
}
