import type { Metadata } from "next";
import { AppShell } from "@/components/dashboard/app-shell";
import { JurorPanel } from "./juror-panel";

export const metadata: Metadata = {
  title: "Jury",
  description:
    "Register as a Verdict juror, stake, and vote one person, one vote on disputed markets with commit-reveal.",
};

export default function JuryPage() {
  return (
    <AppShell
      title="Jury"
      description="Register, stake, and vote one person, one vote on disputed markets. Commit now, reveal once the window opens."
    >
      <JurorPanel />
    </AppShell>
  );
}
