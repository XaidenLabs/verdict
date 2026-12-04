import { Suspense } from "react";
import type { Metadata } from "next";
import { AppShell } from "@/components/dashboard/app-shell";
import { StudioForm } from "./studio-form";

export const metadata: Metadata = {
  title: "Market Studio",
  description:
    "Create a Verdict prediction market: structure the rules, watch the hash compute live, and submit a real transaction on Solana devnet.",
};

export default function StudioPage() {
  return (
    <AppShell
      title="Market Studio"
      description="A question becomes structured rules, hashed, and committed on-chain at creation. Nobody can change them later. The hash on the right updates as you type."
    >
      <Suspense fallback={<div className="h-96" />}>
        <StudioForm />
      </Suspense>
    </AppShell>
  );
}
