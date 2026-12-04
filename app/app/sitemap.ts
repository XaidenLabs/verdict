import type { MetadataRoute } from "next";

const SITE_URL = "https://www.verdict-protocol.pro";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();

  // Only static, always-navigable routes are listed here. Market and receipt
  // pages (/markets/[id], /receipt/[id]) are per-market on-chain state with
  // no indexer in front of them (by design, see README), so they aren't
  // enumerable ahead of time and are reached instead via the /markets list.
  const routes = ["", "/markets", "/studio", "/jury", "/docs", "/changelog"];

  return routes.map((route) => ({
    url: `${SITE_URL}${route}`,
    lastModified: now,
    changeFrequency: route === "" ? "weekly" : "daily",
    priority: route === "" ? 1 : 0.7,
  }));
}
