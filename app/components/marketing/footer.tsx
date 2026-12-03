"use client";

import { useEffect, useState } from "react";

const BUILD_YEAR = 2026;

export function MarketingFooter() {
  const [year, setYear] = useState(BUILD_YEAR);
  useEffect(() => setYear(new Date().getFullYear()), []);

  const navItems = [
    { label: "Markets", href: "/markets" },
    { label: "Studio", href: "/studio" },
    { label: "Jury", href: "/jury" },
    { label: "Docs", href: "/docs" },
    { label: "Changelog", href: "/changelog" },
    { label: "GitHub", href: "https://github.com/XaidenLabs/verdict" },
  ];

  return (
    <footer
      style={{
        backgroundColor: "#050505",
        color: "#ffffff",
        padding: "4rem 2rem 2rem",
        position: "relative",
        overflow: "hidden",
        borderTop: "1px solid rgba(255,255,255,0.05)",
      }}
    >
      <div className="vd-container" style={{ maxWidth: "1200px", margin: "0 auto" }}>
        <div
          style={{
            display: "flex",
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "flex-start",
            marginBottom: "6rem",
            flexWrap: "wrap",
            gap: "2rem",
          }}
        >
          <div>
            <p style={{ fontSize: "0.875rem", color: "var(--vd-text-muted, #888)", marginBottom: "0.5rem" }}>
              Built for the Solana hackathon:
            </p>
            <a
              href="https://github.com/XaidenLabs/verdict"
              target="_blank"
              rel="noopener noreferrer"
              className="vd-footer-contact-link"
              style={{
                fontSize: "1.25rem",
                color: "white",
                textDecoration: "none",
                borderBottom: "1px solid rgba(255,255,255,0.2)",
                paddingBottom: "2px",
                transition: "border-color 0.2s",
              }}
            >
              github.com/XaidenLabs/verdict
            </a>
          </div>

          <nav>
            <ul style={{ display: "flex", gap: "2rem", listStyle: "none", padding: 0, margin: 0 }}>
              {navItems.map((item) => (
                <li key={item.label}>
                  <a
                    href={item.href}
                    target={item.href.startsWith("http") ? "_blank" : undefined}
                    rel={item.href.startsWith("http") ? "noopener noreferrer" : undefined}
                    className="vd-footer-nav-link"
                    style={{
                      color: "white",
                      textDecoration: "none",
                      fontSize: "0.875rem",
                      fontWeight: 500,
                      opacity: 0.7,
                      transition: "opacity 0.2s",
                    }}
                  >
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </div>

        <div style={{ textAlign: "center", marginBottom: "2rem", userSelect: "none" }}>
          <h1
            style={{
              fontSize: "clamp(2rem, 8vw, 6rem)",
              fontWeight: 900,
              margin: 0,
              lineHeight: 0.9,
              letterSpacing: "-0.02em",
              background: "linear-gradient(180deg, #FFFFFF 0%, #666666 100%)",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
              fontFamily: "'Fira Code', monospace",
              maxWidth: "100%",
              wordWrap: "break-word",
            }}
          >
            VERDICT
          </h1>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            borderTop: "1px solid rgba(255,255,255,0.1)",
            paddingTop: "2rem",
            fontSize: "0.75rem",
            color: "#666",
            flexWrap: "wrap",
            gap: "1rem",
          }}
        >
          <p>© {year} Verdict</p>
          <p>Resolution layer for Solana prediction markets · Devnet, unaudited</p>
        </div>
      </div>
    </footer>
  );
}
