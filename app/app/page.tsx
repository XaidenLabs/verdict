import Link from "next/link";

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
    <div className="flex flex-col flex-1 bg-zinc-50 dark:bg-black">
      <main className="mx-auto w-full max-w-4xl flex-1 px-6 py-24 sm:px-10">
        <p className="text-sm font-medium uppercase tracking-widest text-zinc-500">
          Verdict — devnet, unaudited
        </p>
        <h1 className="mt-4 max-w-2xl text-4xl font-semibold tracking-tight text-black dark:text-zinc-50 sm:text-5xl">
          Trade uncertainty. Settle with certainty.
        </h1>
        <p className="mt-6 max-w-xl text-lg leading-8 text-zinc-600 dark:text-zinc-400">
          A plug-in resolution layer for prediction markets on Solana. Verdict
          creates every market it resolves via CPI into PREDICT&apos;s pm-AMM,
          then enforces program-defined rules instead of admin-only
          resolution.
        </p>

        <div className="mt-10 flex gap-4">
          <Link
            href="/studio"
            className="rounded-full bg-black px-5 py-3 text-sm font-medium text-white hover:bg-zinc-800 dark:bg-white dark:text-black dark:hover:bg-zinc-200"
          >
            Open Market Studio
          </Link>
          <Link
            href="/markets"
            className="rounded-full border border-zinc-300 px-5 py-3 text-sm font-medium text-black hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-50 dark:hover:bg-zinc-900"
          >
            View markets
          </Link>
        </div>

        <h2 className="mt-20 text-sm font-medium uppercase tracking-widest text-zinc-500">
          Five layers
        </h2>
        <ol className="mt-6 grid gap-6 sm:grid-cols-2">
          {LAYERS.map((layer, i) => (
            <li
              key={layer.name}
              className="rounded-2xl border border-zinc-200 p-5 dark:border-zinc-800"
            >
              <span className="text-xs font-mono text-zinc-400">
                {String(i + 1).padStart(2, "0")}
              </span>
              <h3 className="mt-1 font-semibold text-black dark:text-zinc-50">
                {layer.name}
              </h3>
              <p className="mt-1 text-sm leading-6 text-zinc-600 dark:text-zinc-400">
                {layer.body}
              </p>
            </li>
          ))}
        </ol>

        <h2 className="mt-20 text-sm font-medium uppercase tracking-widest text-zinc-500">
          For builders
        </h2>
        <p className="mt-4 max-w-xl text-sm leading-6 text-zinc-600 dark:text-zinc-400">
          Any prediction market can call Verdict with one CPI.{" "}
          <Link href="/docs" className="underline">
            Read the SDK docs
          </Link>
          .
        </p>
      </main>
    </div>
  );
}
