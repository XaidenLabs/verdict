"use client";

import { useState } from "react";
import { AnimatePresence } from "framer-motion";
import { MarketingPreloader } from "./preloader";
import "@/styles/verdict-marketing.css";

export function MarketingShell({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);

  return (
    <div className="vd-root">
      <AnimatePresence>
        {loading && <MarketingPreloader key="preloader" onComplete={() => setLoading(false)} />}
      </AnimatePresence>
      <div className={loading ? "overflow-hidden h-screen" : ""}>{children}</div>
    </div>
  );
}
