"use client";

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Menu, X, ArrowRight } from "lucide-react";
import Link from "next/link";

// Mirrors the landing page's own sections, top to bottom.
const navLinks = [
  { name: "Features", href: "/#features" },
  { name: "Live on Devnet", href: "/#live-on-devnet" },
  { name: "How it Works", href: "/#how-it-works" },
  { name: "Docs", href: "/docs" },
  { name: "GitHub", href: "https://github.com/XaidenLabs/verdict" },
];

export function MarketingNavbar() {
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 50);
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  return (
    <nav className={`vd-navbar ${scrolled ? "vd-scrolled" : ""}`}>
      <div className="vd-container vd-nav-container">
        <Link href="/" className="vd-nav-logo">
          VERDICT
        </Link>

        <div className="vd-nav-links vd-desktop-only">
          {navLinks.map((link) => (
            <a
              key={link.name}
              href={link.href}
              target={link.href.startsWith("http") ? "_blank" : undefined}
              rel={link.href.startsWith("http") ? "noopener noreferrer" : undefined}
              className="vd-nav-link"
            >
              {link.name}
            </a>
          ))}
        </div>

        <div
          className="vd-desktop-only"
          style={{ display: "flex", gap: "1rem", alignItems: "center" }}
        >
          <Link href="/markets" className="vd-btn vd-btn-primary">
            Get Started
          </Link>
        </div>

        <div className="vd-mobile-only">
          <button onClick={() => setMobileMenuOpen(!mobileMenuOpen)} style={{ color: "white" }}>
            {mobileMenuOpen ? <X /> : <Menu />}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            style={{
              position: "absolute",
              top: "var(--vd-nav-height)",
              left: 0,
              right: 0,
              background: "rgba(10, 10, 10, 0.95)",
              borderBottom: "1px solid var(--vd-border-color)",
              padding: "1.5rem",
              display: "flex",
              flexDirection: "column",
              gap: "1rem",
            }}
          >
            {navLinks.map((link) => (
              <a
                key={link.name}
                href={link.href}
                style={{ color: "white", fontSize: "1.1rem", fontWeight: 500 }}
                onClick={() => setMobileMenuOpen(false)}
              >
                {link.name}
              </a>
            ))}
            <Link
              href="/markets"
              className="vd-btn vd-btn-primary"
              style={{ width: "100%", justifyContent: "center" }}
              onClick={() => setMobileMenuOpen(false)}
            >
              Get Started <ArrowRight size={16} />
            </Link>
          </motion.div>
        )}
      </AnimatePresence>
    </nav>
  );
}
