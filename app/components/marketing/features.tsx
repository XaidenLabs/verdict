"use client";

import { motion } from "framer-motion";
import {
  ShieldCheck,
  Zap,
  Workflow,
  Gavel,
  FileCheck2,
  Link2,
  Wallet,
  Search,
  Lock,
} from "lucide-react";

const features = [
  {
    icon: <ShieldCheck size={24} />,
    iconColor: "#a855f7",
    iconBg: "rgba(168,85,247,0.12)",
    title: "Program-Enforced Resolution",
    desc: "A market's rules are structured, hashed, and locked on-chain at creation. Nobody — not Verdict, not the market creator — can change them later.",
    badge: "rules_hash: [u8; 32]",
  },
  {
    icon: <Zap size={24} />,
    iconColor: "#818cf8",
    iconBg: "rgba(129,140,248,0.12)",
    title: "Pyth Auto-Settlement",
    desc: "Price questions settle themselves. Once a market expires, anyone can post a Pyth price update and push it through — earliest valid price wins.",
    badge: "submitPriceEvidence()",
  },
  {
    icon: <Workflow size={24} />,
    iconColor: "#22d3ee",
    iconBg: "rgba(34,211,238,0.12)",
    title: "Bonded Optimistic Proposals",
    desc: "For questions nothing can price automatically, someone proposes an answer with a bond. If nobody disputes it in the window, it stands.",
    badge: "proposeOutcome()",
  },
  {
    icon: <Gavel size={24} />,
    iconColor: "#4ade80",
    iconBg: "rgba(74,222,128,0.12)",
    title: "Staked Jury, Commit-Reveal",
    desc: "A disputed proposal goes to staked jurors who vote one person, one vote — commit, then reveal, so nobody can copy the leading answer.",
    badge: "commitVote() · revealVote()",
  },
  {
    icon: <FileCheck2 size={24} />,
    iconColor: "#eab308",
    iconBg: "rgba(234,179,8,0.12)",
    title: "Public Receipts",
    desc: "Every settled market has a verifiable record of exactly why it paid out — rules hash, evidence, vote tally — readable with no wallet required.",
    badge: "getReceipt()",
  },
  {
    icon: <Link2 size={24} />,
    iconColor: "#c084fc",
    iconBg: "rgba(192,132,252,0.12)",
    title: "CPI-Native Integration",
    desc: "Verdict creates every market it resolves via CPI into pm-AMM, with its own resolver PDA as the on-chain authority — never a human admin key.",
    badge: "pm_amm::resolve_market",
  },
  {
    icon: <Wallet size={24} />,
    iconColor: "#34d399",
    iconBg: "rgba(52,211,153,0.12)",
    title: "TypeScript SDK on npm",
    desc: "@verdict-protocol/sdk hand-encodes instruction builders for all 16 instructions, and runs identically in Node and in the browser.",
    badge: "npm install @verdict-protocol/sdk",
  },
  {
    icon: <Search size={24} />,
    iconColor: "#facc15",
    iconBg: "rgba(250,204,21,0.12)",
    title: "42 LiteSVM Tests",
    desc: "Every instruction gets a test before the next one starts, including clock-warped settle/claim flows the upstream program's own tests skip.",
    badge: "cargo test -p verdict",
  },
  {
    icon: <Lock size={24} />,
    iconColor: "#60a5fa",
    iconBg: "rgba(96,165,250,0.12)",
    title: "Devnet, Unaudited, Honest About It",
    desc: "Nothing here is mocked. pm-AMM is unaudited, so Verdict says so and stays off mainnet until that changes.",
    badge: null,
  },
];

export function MarketingFeatures() {
  return (
    <section id="features" className="vd-features" style={{ position: "relative" }}>
      <div
        style={{
          position: "absolute",
          top: 0,
          right: 0,
          width: "600px",
          height: "600px",
          background: "radial-gradient(circle, rgba(99,102,241,0.1) 0%, transparent 70%)",
          borderRadius: "50%",
          filter: "blur(120px)",
          opacity: 0.2,
          pointerEvents: "none",
        }}
      />

      <div className="vd-container" style={{ position: "relative", zIndex: 10 }}>
        <div style={{ textAlign: "center", marginBottom: "4rem" }}>
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            viewport={{ once: true }}
          >
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "0.5rem",
                padding: "0.4rem 1rem",
                borderRadius: 999,
                background: "rgba(99,102,241,0.1)",
                border: "1px solid rgba(99,102,241,0.3)",
                color: "#818cf8",
                fontSize: "0.8rem",
                fontWeight: 600,
                letterSpacing: "0.05em",
                textTransform: "uppercase",
                marginBottom: "1.25rem",
              }}
            >
              Features
            </div>
            <h2 className="vd-text-gradient" style={{ fontSize: "3rem", fontWeight: 700, marginBottom: "1rem" }}>
              Rules, Not an Admin
            </h2>
            <p
              style={{
                fontSize: "1.125rem",
                maxWidth: "42rem",
                marginLeft: "auto",
                marginRight: "auto",
                color: "var(--vd-text-muted)",
              }}
            >
              Verdict replaces &quot;trust one account to decide who won&quot; with
              rules enforced by the program itself — from price feeds to a jury
              of your peers.
            </p>
          </motion.div>
        </div>

        <div className="vd-features-grid">
          {features.map((feature, index) => (
            <motion.div
              key={index}
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.07, duration: 0.5 }}
              viewport={{ once: true }}
              className="vd-card vd-feature-card"
            >
              <div className="vd-feature-icon" style={{ background: feature.iconBg, color: feature.iconColor }}>
                {feature.icon}
              </div>

              <h3 style={{ fontSize: "1.15rem", fontWeight: 600, marginBottom: "0.5rem", color: "white" }}>
                {feature.title}
              </h3>

              <p style={{ lineHeight: 1.65, fontSize: "0.925rem", flex: 1, color: "var(--vd-text-muted)" }}>
                {feature.desc}
              </p>

              {feature.badge && (
                <div style={{ marginTop: "1.25rem" }}>
                  <code
                    style={{
                      background: "rgba(0,0,0,0.4)",
                      border: "1px solid rgba(255,255,255,0.08)",
                      padding: "0.3rem 0.65rem",
                      borderRadius: 6,
                      fontSize: "0.78rem",
                      fontFamily: "Fira Code, monospace",
                      color: feature.iconColor,
                    }}
                  >
                    {feature.badge}
                  </code>
                </div>
              )}
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
