import Link from "next/link";
import { AnimatedShinyText } from "@/components/ui/animated-shiny-text";
import { BorderBeam } from "@/components/ui/border-beam";
import { Marquee } from "@/components/magicui/marquee";
import { ResolutionTimelineCard } from "@/components/resolution-timeline-card";
import { SiteHeader } from "@/components/site-header";
import { cn } from "@/lib/utils";

const STACK = [
  "Solana",
  "Anchor",
  "pm-AMM",
  "Pyth Network",
  "Metaplex",
  "LiteSVM",
];

const LAYERS = [
  {
    name: "Compile",
    body: "A question becomes structured rules, hashed and committed on-chain at creation. Nobody can change them later.",
  },
  {
    name: "Auto-settle",
    body: "Price questions settle from Pyth, with an earliest-valid-price-wins challenge.",
  },
  {
    name: "Optimistic",
    body: "Anyone proposes an outcome with a bond. If no one disputes it in the window, it settles.",
  },
  {
    name: "Dispute → jury",
    body: "A challenged proposal goes to staked jurors who vote one person, one vote, commit-reveal, with slashing.",
  },
  {
    name: "Receipt",
    body: "Every settlement carries a public, verifiable proof of why it paid out.",
  },
];

export default function Home() {
  return (
    <div className="flex flex-1 flex-col bg-background">
      <SiteHeader />
      <main className="flex-1 pt-14">
        <section className="relative mx-auto mt-32 max-w-5xl px-6 text-center sm:px-8">
          <Link
            href="/changelog"
            className={cn(
              "group inline-flex h-7 items-center justify-between gap-1 rounded-full border border-border px-3 text-xs transition-all hover:bg-accent",
            )}
          >
            <AnimatedShinyText>
              <span>Devnet — Day 1: pm-AMM integration verified</span>
            </AnimatedShinyText>
          </Link>

          <h1 className="mx-auto mt-6 max-w-3xl text-balance bg-gradient-to-br from-foreground from-30% to-foreground/40 bg-clip-text py-2 text-5xl font-medium leading-none tracking-tighter text-transparent sm:text-6xl md:text-7xl">
            Trade uncertainty.
            <br />
            Settle with certainty.
          </h1>

          <p className="mx-auto mt-6 max-w-xl text-balance text-lg tracking-tight text-muted-foreground">
            A plug-in resolution layer for prediction markets on Solana.
            Verdict creates every market it resolves via CPI into PREDICT&apos;s
            pm-AMM, then enforces program-defined rules instead of admin-only
            resolution.
          </p>

          <div className="mt-8 flex items-center justify-center gap-3">
            <Link
              href="/studio"
              className="inline-flex h-9 items-center justify-center gap-1 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground shadow transition-colors hover:bg-primary/90"
            >
              Open Market Studio
            </Link>
            <Link
              href="/docs"
              className="inline-flex h-9 items-center justify-center rounded-lg border border-border px-4 text-sm font-medium transition-colors hover:bg-accent"
            >
              Read the docs
            </Link>
          </div>

          <div className="relative mx-auto mt-20 max-w-4xl [perspective:2000px]">
            <div className="relative rounded-xl border border-border">
              <ResolutionTimelineCard />
              <BorderBeam size={200} duration={10} colorFrom="#22d3ee" colorTo="#a78bfa" />
            </div>
          </div>
        </section>

        <section className="mx-auto mt-28 max-w-5xl px-6 sm:px-8">
          <p className="text-center text-xs font-medium uppercase tracking-widest text-muted-foreground">
            Built with
          </p>
          <Marquee className="mt-6 [--duration:30s]" pauseOnHover>
            {STACK.map((name) => (
              <span
                key={name}
                className="rounded-full border border-border px-4 py-1.5 text-sm text-muted-foreground"
              >
                {name}
              </span>
            ))}
          </Marquee>
        </section>

        <section className="mx-auto mt-28 max-w-4xl px-6 sm:px-8">
          <h2 className="text-center text-sm font-medium uppercase tracking-widest text-muted-foreground">
            Five layers
          </h2>
          <ol className="mt-8 grid gap-6 sm:grid-cols-2">
            {LAYERS.map((layer, i) => (
              <li
                key={layer.name}
                className="rounded-2xl border border-border p-5"
              >
                <span className="font-mono text-xs text-muted-foreground">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <h3 className="mt-1 font-semibold text-foreground">{layer.name}</h3>
                <p className="mt-1 text-sm leading-6 text-muted-foreground">
                  {layer.body}
                </p>
              </li>
            ))}
          </ol>
        </section>

        <section className="mx-auto mt-28 max-w-4xl px-6 sm:px-8">
          <h2 className="text-center text-sm font-medium uppercase tracking-widest text-muted-foreground">
            Live on devnet
          </h2>
          <div className="mt-8 rounded-2xl border border-dashed border-border p-8 text-center">
            <p className="text-sm text-muted-foreground">
              The markets list is read live from the program, with no
              indexer and no wallet required - nothing you see there is a
              mockup.
            </p>
            <Link
              href="/markets"
              className="mt-4 inline-flex h-9 items-center justify-center gap-1 rounded-lg border border-border px-4 text-sm font-medium transition-colors hover:bg-accent"
            >
              Browse markets →
            </Link>
          </div>
        </section>

        <section className="mx-auto mt-28 max-w-3xl px-6 pb-28 text-center sm:px-8">
          <h2 className="text-balance text-3xl font-medium tracking-tight sm:text-4xl">
            Any prediction market can call Verdict with one CPI.
          </h2>
          <p className="mt-4 text-muted-foreground">
            Unaudited, devnet only. Built for the Solana Perps and Prediction
            Markets hackathon.
          </p>
          <div className="mt-8 flex items-center justify-center gap-3">
            <Link
              href="/docs"
              className="inline-flex h-9 items-center justify-center gap-1 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground shadow transition-colors hover:bg-primary/90"
            >
              Read the SDK docs
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-border/50">
        <div className="mx-auto flex max-w-5xl flex-col gap-4 px-6 py-10 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <span>Verdict — devnet, unaudited</span>
          <div className="flex gap-6">
            <Link href="/changelog" className="hover:text-foreground">
              Changelog
            </Link>
            <Link href="/docs" className="hover:text-foreground">
              Docs
            </Link>
            <a
              href="https://github.com/Mattdgn/pm-amm"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-foreground"
            >
              pm-AMM
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
