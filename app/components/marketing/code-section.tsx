"use client";

import { motion } from "framer-motion";
import { Check } from "lucide-react";

export function MarketingCodeSection() {
  return (
    <section
      id="how-it-works"
      className="vd-features"
      style={{
        background: "#050505",
        borderTop: "1px solid var(--vd-border-color)",
        borderBottom: "1px solid var(--vd-border-color)",
      }}
    >
      <div
        className="vd-container"
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
          gap: "4rem",
          alignItems: "center",
        }}
      >
        <motion.div
          initial={{ opacity: 0, x: -50 }}
          whileInView={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.8 }}
          viewport={{ once: true }}
        >
          <div
            className="vd-hero-badge"
            style={{
              display: "inline-flex",
              marginBottom: "1.5rem",
              background: "rgba(99,102,241,0.1)",
              borderColor: "rgba(99,102,241,0.2)",
              color: "var(--vd-brand-light)",
            }}
          >
            Two ways to settle
          </div>
          <h2 style={{ fontSize: "3rem", lineHeight: 1.2, fontWeight: 700, color: "white", marginBottom: "1.5rem" }}>
            Pick the Resolution <br />
            <span style={{ color: "var(--vd-brand-light)" }}>That Fits the Question</span>
          </h2>
          <p
            style={{
              fontSize: "1.125rem",
              color: "var(--vd-text-muted)",
              marginBottom: "2rem",
              lineHeight: 1.7,
            }}
          >
            Not every question has a price to read. Verdict supports automatic
            settlement for anything Pyth already tracks, and bonded
            optimistic settlement — with a jury fallback — for anything it
            doesn&apos;t.
          </p>

          <ul style={{ listStyle: "none", padding: 0, display: "flex", flexDirection: "column", gap: "1rem" }}>
            {[
              "Price markets settle from Pyth, no human involved",
              "Optimistic markets settle from a bonded proposal",
              "Disputed proposals go to a staked jury",
              "Every path ends in the same public receipt",
            ].map((item, i) => (
              <li key={i} style={{ display: "flex", alignItems: "center", gap: "0.75rem", color: "#e5e5e5" }}>
                <div
                  style={{
                    width: "20px",
                    height: "20px",
                    borderRadius: "50%",
                    background: "rgba(34,197,94,0.2)",
                    border: "1px solid rgba(34,197,94,0.3)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                  }}
                >
                  <Check size={12} color="#4ade80" />
                </div>
                {item}
              </li>
            ))}
          </ul>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, x: 50 }}
          whileInView={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.8 }}
          viewport={{ once: true }}
          style={{ position: "relative" }}
        >
          <div
            style={{
              position: "absolute",
              inset: -4,
              background: "linear-gradient(to right, #4f46e5, #9333ea)",
              borderRadius: "12px",
              opacity: 0.2,
              filter: "blur(8px)",
              zIndex: 0,
            }}
          />
          <div className="vd-code-preview" style={{ position: "relative", zIndex: 1, background: "#0f0f0f" }}>
            <div className="vd-terminal-header" style={{ background: "rgba(255,255,255,0.03)" }}>
              <div style={{ display: "flex", gap: "0.5rem" }}>
                <div className="vd-terminal-dot vd-dot-red" />
                <div className="vd-terminal-dot vd-dot-yellow" />
                <div className="vd-terminal-dot vd-dot-green" />
              </div>
              <span style={{ marginLeft: "auto", marginRight: "auto", fontSize: "12px", color: "#666" }}>
                terminal
              </span>
            </div>
            <div className="vd-terminal-body" style={{ lineHeight: 1.8, fontFamily: "monospace" }}>
              <div style={{ color: "#666" }}># Has a price feed? Settle automatically.</div>
              <div style={{ color: "white" }}>
                <span style={{ color: "#eab308" }}>await</span> verdict.createPriceMarket(&#123; ... &#125;)
              </div>
              <br />
              <div style={{ color: "#666" }}># Nothing to price? Propose, then dispute if needed.</div>
              <div style={{ color: "white" }}>
                <span style={{ color: "#eab308" }}>await</span> verdict.createOptimisticMarket(&#123; ... &#125;)
              </div>
              <br />
              <div style={{ color: "#4ade80" }}>{`✔ Either way: a public receipt, no admin key.`}</div>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
