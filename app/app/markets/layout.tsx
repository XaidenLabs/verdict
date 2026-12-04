import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Markets",
  description:
    "Every Verdict market on devnet, read directly from the program. No indexer, no wallet required to browse.",
};

export default function MarketsLayout({ children }: { children: ReactNode }) {
  return children;
}
