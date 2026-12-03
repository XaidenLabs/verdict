import { Suspense } from "react";
import { DashboardShell } from "@/components/dashboard/shell";
import { StudioForm } from "./studio-form";

export default function StudioPage() {
  return (
    <DashboardShell
      title="Market Studio"
      subtitle="A question becomes structured rules, hashed, and committed on-chain at creation — nobody can change them later. The hash on the right updates as you type."
    >
      <Suspense fallback={<div style={{ height: "24rem" }} />}>
        <StudioForm />
      </Suspense>
    </DashboardShell>
  );
}
