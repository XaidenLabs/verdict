"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";

export function MarketingPreloader({ onComplete }: { onComplete: () => void }) {
  const [progress, setProgress] = useState(0);
  const [text, setText] = useState("Initializing Protocol...");

  useEffect(() => {
    const timer = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 100) {
          clearInterval(timer);
          setTimeout(onComplete, 500);
          return 100;
        }

        const increment = Math.random() * 15;
        const newProgress = Math.min(prev + increment, 100);

        if (newProgress > 30 && newProgress < 60) setText("Connecting to Solana Devnet...");
        if (newProgress >= 60 && newProgress < 90) setText("Verifying Resolver PDA...");
        if (newProgress >= 90) setText("System Ready.");

        return newProgress;
      });
    }, 150);

    document.body.style.overflow = "hidden";

    return () => {
      clearInterval(timer);
      document.body.style.overflow = "unset";
    };
  }, [onComplete]);

  return (
    <motion.section
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.8, ease: "easeInOut" } }}
      className="vd-preloader"
    >
      <div style={{ position: "relative", width: "300px", textAlign: "center" }}>
        <motion.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.5 }}
          style={{
            margin: "0 auto 2rem",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontFamily: "'Fira Code', monospace",
            fontWeight: 800,
            fontSize: "2.25rem",
            letterSpacing: "-0.02em",
            color: "white",
          }}
        >
          VERDICT
        </motion.div>

        <div
          style={{
            fontSize: "0.875rem",
            color: "var(--vd-brand-light)",
            marginBottom: "1rem",
            height: "24px",
          }}
        >
          {text}
        </div>

        <div
          style={{
            width: "100%",
            height: "4px",
            background: "rgba(255,255,255,0.1)",
            borderRadius: "2px",
            overflow: "hidden",
            position: "relative",
          }}
        >
          <motion.div
            style={{
              height: "100%",
              background: "var(--vd-brand-primary)",
              boxShadow: "0 0 10px var(--vd-brand-primary)",
            }}
            initial={{ width: 0 }}
            animate={{ width: `${progress}%` }}
            transition={{ ease: "linear" }}
          />
        </div>

        <div style={{ marginTop: "0.5rem", fontSize: "0.75rem", color: "var(--vd-text-muted)", textAlign: "right" }}>
          {Math.round(progress)}%
        </div>
      </div>

      <div
        style={{
          position: "absolute",
          inset: 0,
          backgroundImage:
            "linear-gradient(rgba(255, 255, 255, 0.03) 1px, transparent 1px), linear-gradient(90deg, rgba(255, 255, 255, 0.03) 1px, transparent 1px)",
          backgroundSize: "4rem 4rem",
          opacity: 0.2,
          pointerEvents: "none",
          zIndex: -1,
        }}
      />
    </motion.section>
  );
}
