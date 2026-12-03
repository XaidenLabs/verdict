"use client";

import { motion } from "framer-motion";

export function MarketingHero() {
  return (
    <section className="vd-hero">
      <div className="vd-hero-bg-glow" />
      <div className="vd-hero-grid" />

      <div className="vd-container vd-hero-content">
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, ease: "easeOut" }}
        >
          <div className="vd-hero-badge" style={{ marginBottom: "1rem" }}>
            <span
              style={{
                display: "block",
                width: 8,
                height: 8,
                borderRadius: "50%",
                background: "var(--vd-brand-light)",
              }}
            />
            <span>Live on Solana Devnet · 16 instructions shipped</span>
          </div>

          <h1 className="vd-hero-title" style={{ marginBottom: "1rem" }}>
            Trade uncertainty. <br />
            <span className="vd-text-brand-gradient">Settle with certainty.</span>
          </h1>

          <p className="vd-hero-subtitle" style={{ marginBottom: "2rem" }}>
            A resolution layer for prediction markets on Solana. Verdict creates
            every market it resolves via CPI into pm-AMM, then settles it with
            Pyth, a bonded proposal, or a staked jury — never an admin.
          </p>

          <div
            style={{
              marginTop: 0,
              marginBottom: "2rem",
              maxWidth: "600px",
              marginLeft: "auto",
              marginRight: "auto",
            }}
            className="vd-code-preview"
          >
            <div className="vd-terminal-header">
              <div className="flex gap-2">
                <div className="vd-terminal-dot vd-dot-red" />
                <div className="vd-terminal-dot vd-dot-yellow" />
                <div className="vd-terminal-dot vd-dot-green" />
              </div>
              <div style={{ marginLeft: "1rem", fontSize: "0.8rem", color: "#666" }}>
                terminal
              </div>
            </div>
            <div
              className="vd-terminal-body text-left"
              style={{ fontFamily: "monospace", padding: "1rem" }}
            >
              <div style={{ color: "#666" }}># 1. Install the SDK</div>
              <div style={{ color: "white" }}>
                <span style={{ color: "#a855f7" }}>npm</span> install{" "}
                <span style={{ color: "#4ade80" }}>@verdict-protocol/sdk</span>
              </div>

              <div style={{ color: "#666", marginTop: "1.25rem" }}>
                # 2. Create a market and let the rules decide
              </div>
              <div style={{ color: "white" }}>
                <span style={{ color: "#eab308" }}>await</span> verdict.
                <span style={{ color: "#3b82f6" }}>createPriceMarket</span>(&#123;
                ... &#125;)
              </div>
              <div style={{ color: "#666", marginTop: "0.5rem" }}>
                ── end_ts passes, Pyth price lands ──
              </div>
              <div style={{ color: "white" }}>
                <span style={{ color: "#eab308" }}>await</span> verdict.
                <span style={{ color: "#3b82f6" }}>settle</span>(marketId)
              </div>
              <div style={{ color: "#4ade80", marginTop: "0.25rem" }}>
                {`✔ Settled from a live Pyth price. No admin involved.`}
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
