import { MarketingShell } from "@/components/marketing/shell";
import { MarketingNavbar } from "@/components/marketing/navbar";
import { MarketingFooter } from "@/components/marketing/footer";
import { DocsContent } from "@/components/marketing/docs-content";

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
