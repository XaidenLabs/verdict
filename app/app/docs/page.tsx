import type { Metadata } from "next";
import { MarketingShell } from "@/components/marketing/shell";
import { MarketingNavbar } from "@/components/marketing/navbar";
import { MarketingFooter } from "@/components/marketing/footer";
import { DocsContent } from "@/components/marketing/docs-content";

export const metadata: Metadata = {
  title: "Docs",
  description:
    "Integrate Verdict: create, watch, and settle a prediction market from @verdict-protocol/sdk in a few lines of code.",
};

export default function DocsPage() {
  return (
    <MarketingShell>
      <div>
        <MarketingNavbar />
        <DocsContent />
        <MarketingFooter />
      </div>
    </MarketingShell>
  );
}
