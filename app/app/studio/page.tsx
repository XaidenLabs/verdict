import { Suspense } from "react";
import { SiteHeader } from "@/components/site-header";
import { StudioForm } from "./studio-form";

export default function StudioPage() {
  return (
    <div className="flex flex-1 flex-col bg-background">
      <SiteHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 px-6 pt-28 pb-24 sm:px-8">
        <h1 className="text-3xl font-semibold tracking-tight">Market Studio</h1>
        <p className="mt-2 max-w-xl text-muted-foreground">
          A question becomes structured rules, hashed, and committed on-chain
          at creation — nobody can change them later. The hash on the right
          updates as you type.
        </p>
        <div className="mt-10">
          <Suspense fallback={<div className="h-96" />}>
            <StudioForm />
          </Suspense>
        </div>
      </main>
    </div>
  );
}
