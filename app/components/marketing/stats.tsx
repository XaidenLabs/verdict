"use client";

import { motion } from "framer-motion";

const stats = [
  { label: "On-Chain Instructions", value: "16" },
  { label: "LiteSVM Tests Passing", value: "42" },
  { label: "Markets Settled Live", value: "2" },
  { label: "Admin-Decided Outcomes", value: "0" },
];

export function MarketingStats() {
  return (
    <section className="vd-stats-section" style={{ position: "relative", overflow: "hidden" }}>
      <div
        style={{
          position: "absolute",
          top: "50%",
          left: "50%",
          transform: "translate(-50%, -50%)",
          width: "800px",
          height: "300px",
          background: "radial-gradient(ellipse at center, rgba(99,102,241,0.15), transparent 70%)",
          borderRadius: "50%",
          filter: "blur(100px)",
          opacity: 0.2,
          pointerEvents: "none",
        }}
      />

      <div className="vd-container" style={{ position: "relative", zIndex: 10 }}>
        <div className="vd-stats-grid">
          {stats.map((stat, index) => (
            <motion.div
              key={index}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.1, duration: 0.5 }}
              viewport={{ once: true }}
              className="vd-stat-item"
            >
              <h3 className="vd-stat-value">{stat.value}</h3>
              <p className="vd-stat-label">{stat.label}</p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
