import { DashboardShell } from "@/components/dashboard/shell";
import { JurorPanel } from "./juror-panel";

export default function JuryPage() {
  return (
    <DashboardShell
      title="Jury"
      subtitle="Register, stake, and vote one person, one vote on disputed markets — commit now, reveal once the window opens."
    >
      <JurorPanel />
    </DashboardShell>
  );
}
