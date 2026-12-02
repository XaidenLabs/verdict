import { SiteHeader } from "@/components/site-header";

function Code({ children }: { children: string }) {
  return (
    <pre className="mt-3 overflow-auto rounded-xl border border-border bg-card p-4 text-xs leading-6">
      <code>{children}</code>
    </pre>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-12 first:mt-0">
      <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
      <div className="mt-3 flex flex-col gap-3 text-sm leading-6 text-muted-foreground [&_strong]:text-foreground">
        {children}
      </div>
    </section>
  );
}

export default function DocsPage() {
  return (
    <div className="flex flex-1 flex-col bg-background">
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-6 pt-28 pb-24 sm:px-8">
        <h1 className="text-3xl font-semibold tracking-tight">Integrate Verdict</h1>
        <p className="mt-2 max-w-xl text-muted-foreground">
          Any Solana program with an authority-based resolve function can plug
          in the same way pm-AMM does. This page is everything you need to
          create, watch, and settle a market from <code>@verdict-protocol/sdk</code> -
          no Anchor IDL client, just a thin wrapper over real transactions.
        </p>

        <Section title="Install">
          <p>
            Not yet published - for now, build the SDK from source and
            install the tarball it packs:
          </p>
          <Code>{`cd sdk && npm install && npm run build && npm pack --pack-destination .
cd ../your-app && npm install ../verdict/sdk/verdict-sdk-0.0.1.tgz`}</Code>
          <p>
            (Why a tarball and not <code>file:../sdk</code>? See{" "}
            <code>docs/09-decisions-and-risks.md</code> decision D15 in the
            repo - short version: Next.js/Turbopack won&apos;t resolve a
            module through a symlink that escapes your app&apos;s directory.)
          </p>
        </Section>

        <Section title="1. Connect">
          <p>
            <code>Verdict</code> wraps a <code>Connection</code> and anything
            that can sign a transaction - a wallet-adapter wallet, a{" "}
            <code>Keypair</code>-backed signer, whatever you have.
          </p>
          <Code>{`import { Connection } from "@solana/web3.js";
import { Verdict } from "@verdict-protocol/sdk";

const verdict = new Verdict(
  new Connection("https://api.devnet.solana.com", "confirmed"),
  wallet, // { publicKey, signTransaction }
);`}</Code>
        </Section>

        <Section title="2. Create a market">
          <p>
            Two kinds. A <strong>price market</strong> settles itself from
            Pyth once it expires - no further calls needed from you unless
            evidence never shows up (then anyone can call{" "}
            <code>escalateStale</code>). An <strong>optimistic market</strong>{" "}
            settles from a bonded proposal, with a dispute path to a jury if
            someone challenges it.
          </p>
          <Code>{`const { marketId, pmMarket } = await verdict.createPriceMarket({
  creator: wallet.publicKey,
  collateralMint: MOCK_USDC_MINT_DEVNET, // 6 decimals, per pm-AMM
  endTs: BigInt(Math.floor(Date.now() / 1000) + 86_400),
  name: "SOL > $200 by tomorrow",           // <= 64 bytes
  feedId: SOL_USD_FEED_ID,                  // only SOL/USD is wired so far
  comparator: "gt",                         // "gt" | "gte" | "lt" | "lte"
  threshold: 20000n,                        // integer at thresholdExpo
  thresholdExpo: -2,                        // e.g. cents: 20000 * 10^-2 = $200.00
  maxConfBps: 50,                           // reject prices with wide confidence
  maxDelaySecs: 60n,                        // evidence must land within this window of endTs
  rulesHash: Buffer.from(sha256HexOfYourRulesJson, "hex"),
  resolverRentLamports: 60_000_000n,        // funds the resolver PDA; pm-AMM's init rent
});

// or:
await verdict.createOptimisticMarket({
  creator: wallet.publicKey,
  collateralMint: MOCK_USDC_MINT_DEVNET,
  endTs: BigInt(Math.floor(Date.now() / 1000) + 86_400),
  name: "Did the event happen as described?",
  rulesHash,
  resolverRentLamports: 60_000_000n,
});`}</Code>
          <p>
            <code>rulesHash</code> is yours to define - it&apos;s just a
            sha256 of whatever canonical JSON you want to commit to being
            unable to change later. <code>sdk/src/rules.ts</code> has the
            exact scheme Verdict&apos;s own Market Studio uses, if you want to
            match it so your markets show up correctly on Verdict&apos;s
            Receipt page too.
          </p>
        </Section>

        <Section title="3. Watch it">
          <Code>{`const market = await verdict.getMarket(marketId);
// market.status: "created" | "priceProposed" | "proposed"
//              | "voting" | "revealing" | "finalized" | "settled"

const all = await verdict.listMarkets(); // getProgramAccounts under the hood`}</Code>
        </Section>

        <Section title="4. Drive it to settlement">
          <p>Price path (usually nobody needs to call anything):</p>
          <Code>{`await verdict.submitPriceEvidence(submitter, marketId, priceUpdateAccount);
// after end_ts + max_delay_secs if no evidence showed up:
await verdict.escalateStale(marketId);
// after the challenge window, permissionless:
await verdict.finalizePrice(marketId);`}</Code>
          <p>Optimistic path:</p>
          <Code>{`await verdict.proposeOutcome(proposer, marketId, "yes", bondMint);
// if nobody disputes within the challenge window, permissionless:
await verdict.finalizeUndisputed(marketId, proposer, bondMint);
// if someone does:
await verdict.dispute(disputer, marketId, bondMint);
// ...jurors commitVote/revealVote, then anyone calls:
await verdict.tally(marketId, proposer, disputer, bondMint);`}</Code>
          <p>Either path ends the same way:</p>
          <Code>{`await verdict.settle(marketId); // CPIs pm_amm::resolve_market, permissionless once Finalized`}</Code>
        </Section>

        <Section title="5. Receipt">
          <p>
            <code>getReceipt(marketId)</code> is the same read as{" "}
            <code>getMarket</code>, named for the use case: it carries the
            rules hash, the evidence or vote tally, and the final outcome -
            everything Verdict&apos;s own <code>/receipt/[id]</code> page
            shows, with no wallet required to read it.
          </p>
        </Section>

        <Section title="Jurors">
          <Code>{`await verdict.registerJuror(authority, stakeAmount, bondMint);
// admin must then call setJurorApproval - MVP allowlist, see docs/09 D7

import { generateSalt, computeCommitment } from "@verdict-protocol/sdk";
const salt = generateSalt();
const commitment = computeCommitment(marketId, "yes", salt, authority);
await verdict.commitVote(authority, marketId, commitment);
// save the salt and your choice somewhere - you need both to reveal
await verdict.revealVote(authority, marketId, "yes", salt);
await verdict.settleVote(authority, marketId, bondMint); // claim reward if you voted with the majority`}</Code>
        </Section>

        <Section title="What this doesn't cover">
          <p>
            Trading YES/NO shares happens on pm-AMM directly, via its own
            swap instruction - that&apos;s outside <code>@verdict-protocol/sdk</code>,
            which is intentionally CPI-scoped to resolution only.
          </p>
        </Section>
      </main>
    </div>
  );
}
