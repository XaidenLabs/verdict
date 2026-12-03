import { MarketingShell } from "@/components/marketing/shell";
import { MarketingNavbar } from "@/components/marketing/navbar";
import { MarketingHero } from "@/components/marketing/hero";
import { MarketingStats } from "@/components/marketing/stats";
import { MarketingFeatures } from "@/components/marketing/features";
import { MarketingAppLinks } from "@/components/marketing/app-links";
import { MarketingCodeSection } from "@/components/marketing/code-section";
import { MarketingCTA } from "@/components/marketing/cta";
import { MarketingFooter } from "@/components/marketing/footer";

export default function Home() {
  return (
    <MarketingShell>
      <div>
        <MarketingNavbar />
        <main>
          <MarketingHero />
          <MarketingStats />
          <MarketingFeatures />
          <MarketingAppLinks />
          <MarketingCodeSection />
          <MarketingCTA />
        </main>
        <MarketingFooter />
      </div>
    </MarketingShell>
  );
}
