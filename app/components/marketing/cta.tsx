"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";

export function MarketingCTA() {
  return (
    <section className="vd-features" style={{ position: "relative", overflow: "hidden" }}>
      <div style={{ position: "absolute", inset: 0, background: "rgba(99,102,241,0.2)" }}>
        <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.8)" }} />
        <div
          style={{
            position: "absolute",
            top: "-50%",
            left: "50%",
            transform: "translateX(-50%)",
            width: "1000px",
            height: "1000px",
            background: "rgba(99,102,241,0.2)",
            borderRadius: "50%",
            filter: "blur(150px)",
            opacity: 0.3,
            pointerEvents: "none",
          }}
        />
      </div>

      <div className="vd-container" style={{ position: "relative", zIndex: 10, textAlign: "center", maxWidth: "56rem" }}>
        <h2
          style={{
            fontSize: "3.75rem",
            lineHeight: 1.1,
            letterSpacing: "-0.025em",
            fontWeight: 700,
            color: "white",
            marginBottom: "2rem",
          }}
        >
          Any prediction market can call <br />
          <span className="vd-text-brand-gradient">Verdict with one CPI.</span>
        </h2>
        <p style={{ fontSize: "1.25rem", color: "var(--vd-text-muted)", marginBottom: "2.5rem" }}>
          Devnet, unaudited, built for the Solana Perps and Prediction Markets
          hackathon.
        </p>

        <div className="vd-cta-buttons">
          <Link href="/docs" className="vd-btn vd-btn-primary" style={{ padding: "1rem 2rem", fontSize: "1.125rem" }}>
            Read the SDK Docs
          </Link>
          <a
            href="https://github.com/XaidenLabs/verdict"
            target="_blank"
            rel="noopener noreferrer"
            className="vd-btn vd-btn-secondary"
            style={{ padding: "1rem 2rem", fontSize: "1.125rem" }}
          >
            View on GitHub
            <ArrowRight size={20} />
          </a>
        </div>
      </div>
    </section>
  );
}
