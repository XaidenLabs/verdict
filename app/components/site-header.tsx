import Link from "next/link";
import { siteConfig } from "@/lib/site";
import { WalletButton } from "@/components/wallet-button";

const NAV_LINKS = [
  { href: "/markets", label: "Markets" },
  { href: "/studio", label: "Studio" },
  { href: "/jury", label: "Jury" },
  { href: "/docs", label: "Docs" },
  { href: "/changelog", label: "Changelog" },
];

export function SiteHeader() {
  return (
    <header className="fixed left-0 top-0 z-50 w-full border-b border-border/50 bg-background/70 backdrop-blur-[12px]">
      <div className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between px-4 sm:px-6">
        <Link href="/" className="shrink-0 text-sm font-semibold tracking-tight">
          {siteConfig.name}
        </Link>
        <nav className="hidden items-center gap-6 sm:flex">
          {NAV_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="text-sm text-muted-foreground transition-colors hover:text-foreground"
            >
              {link.label}
            </Link>
          ))}
        </nav>
        <div className="flex shrink-0 items-center gap-3">
          <a
            href={siteConfig.links.github}
            target="_blank"
            rel="noopener noreferrer"
            className="hidden rounded-md border border-border px-3 py-1.5 text-sm font-medium transition-colors hover:bg-accent sm:inline-block"
          >
            GitHub
          </a>
          <WalletButton />
        </div>
      </div>
    </header>
  );
}
