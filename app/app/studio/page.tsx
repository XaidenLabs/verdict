import { Suspense } from "react";
import { AppShell } from "@/components/dashboard/app-shell";
import { StudioForm } from "./studio-form";

export default function StudioPage() {
  return (
    <AppShell
      title="Market Studio"
      description="A question becomes structured rules, hashed, and committed on-chain at creation — nobody can change them later. The hash on the right updates as you type."
    >
      <Suspense fallback={<div className="h-96" />}>
        <StudioForm />
      </Suspense>
    </AppShell>
  );
}
