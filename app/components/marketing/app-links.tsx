"use client";

import { motion } from "framer-motion";
import { TrendingUp, FlaskConical, Gavel, ArrowRight } from "lucide-react";
import Link from "next/link";

const links = [
  {
    icon: <TrendingUp size={24} />,
    iconColor: "#4ade80",
    iconBg: "rgba(74,222,128,0.12)",
    title: "Markets",
    desc: "Browse every market live, read straight off the program with no indexer - nothing you see here is a mockup.",
    href: "/markets",
    cta: "Browse markets",
  },
  {
    icon: <FlaskConical size={24} />,
    iconColor: "#818cf8",
    iconBg: "rgba(129,140,248,0.12)",
    title: "Studio",
    desc: "Write a question, structure the rules, preview the hash, and create a real price or optimistic market.",
    href: "/studio",
    cta: "Open Market Studio",
  },
  {
    icon: <Gavel size={24} />,
    iconColor: "#a855f7",
    iconBg: "rgba(168,85,247,0.12)",
    title: "Jury",
    desc: "Register, stake, and vote on disputed markets - commit, then reveal, one person one vote.",
    href: "/jury",
    cta: "Go to Jury",
  },
];

export function MarketingAppLinks() {
  return (
    <section id="live-on-devnet" className="vd-features" style={{ position: "relative" }}>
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
                background: "rgba(74,222,128,0.1)",
                border: "1px solid rgba(74,222,128,0.3)",
                color: "#4ade80",
                fontSize: "0.8rem",
                fontWeight: 600,
                letterSpacing: "0.05em",
                textTransform: "uppercase",
                marginBottom: "1.25rem",
              }}
            >
              Live on Devnet
            </div>
            <h2 className="vd-text-gradient" style={{ fontSize: "3rem", fontWeight: 700, marginBottom: "1rem" }}>
              Use the Protocol, Not Just the Docs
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
              Every page below talks to the real, deployed program on devnet -
              create a market, watch it resolve, or stake and vote on one.
            </p>
          </motion.div>
        </div>

        <div className="vd-features-grid">
          {links.map((link, index) => (
            <motion.div
              key={link.title}
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.1, duration: 0.5 }}
              viewport={{ once: true }}
              className="vd-card vd-feature-card"
            >
              <div className="vd-feature-icon" style={{ background: link.iconBg, color: link.iconColor }}>
                {link.icon}
              </div>

              <h3 style={{ fontSize: "1.15rem", fontWeight: 600, marginBottom: "0.5rem", color: "white" }}>
                {link.title}
              </h3>

              <p style={{ lineHeight: 1.65, fontSize: "0.925rem", flex: 1, color: "var(--vd-text-muted)" }}>
                {link.desc}
              </p>

              <div style={{ marginTop: "1.25rem" }}>
                <Link
                  href={link.href}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "0.4rem",
                    color: link.iconColor,
                    fontWeight: 600,
                    fontSize: "0.9rem",
                  }}
                >
                  {link.cta} <ArrowRight size={14} />
                </Link>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
