"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { WalletButton } from "@/components/wallet-button";
import "@/styles/verdict-marketing.css";
import "@/styles/verdict-docs.css";
import "@/styles/verdict-dashboard.css";

const NAV = [
  { href: "/markets", label: "Markets" },
  { href: "/studio", label: "Studio" },
  { href: "/jury", label: "Jury" },
];

export function DashboardShell({
  title,
  subtitle,
  children,
}: {
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();

  return (
    <div className="vd-root vd-dash-shell">
      <aside className="vd-dash-sidebar">
        <Link href="/" className="vd-dash-logo">
          VERDICT
        </Link>

        <nav className="vd-dash-nav">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`vd-dash-nav-link ${pathname?.startsWith(item.href) ? "vd-active" : ""}`}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="vd-dash-sidebar-footer">
          <Link href="/docs" className="vd-dash-nav-link">
            Docs
          </Link>
          <Link href="/changelog" className="vd-dash-nav-link">
            Changelog
          </Link>
          <a
            href="https://github.com/XaidenLabs/verdict"
            target="_blank"
            rel="noopener noreferrer"
            className="vd-dash-nav-link"
          >
            GitHub
          </a>
        </div>
      </aside>

      <div className="vd-dash-main">
        <header className="vd-dash-topbar">
          <WalletButton />
        </header>

        <main className="vd-dash-content">
          {(title || subtitle) && (
            <div className="vd-dash-header">
              {title && <h1 className="vd-dash-title vd-text-gradient">{title}</h1>}
              {subtitle && <p className="vd-dash-subtitle">{subtitle}</p>}
            </div>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
