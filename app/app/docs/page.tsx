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

        <Section title="Before you start">
          <ul className="list-disc space-y-2 pl-4">
            <li>
              <strong>Devnet only.</strong> Point everything at{" "}
              <code>https://api.devnet.solana.com</code> (or another devnet
              RPC). The on-chain program is unaudited - don&apos;t use
              mainnet or point real funds at it.
            </li>
            <li>
              <strong>A funded devnet wallet</strong> for whichever account
              signs each call (creator, proposer, disputer, juror). Airdrop
              with <code>solana airdrop 1 &lt;pubkey&gt; -u devnet</code> or a
              web faucet.
            </li>
            <li>
              <strong>pm-AMM&apos;s devnet mock USDC</strong> as your
              collateral mint - <code>MOCK_USDC_MINT_DEVNET</code>, exported
              by the SDK - unless you&apos;re using your own 6-decimal mint.
            </li>
            <li>
              <strong>You don&apos;t deploy anything.</strong> You call the
              already-deployed Verdict program
              (<code>VERDICT_PROGRAM_ID</code>, exported by the SDK) over CPI
              to the already-deployed pm-AMM. Nothing here requires Anchor,
              Rust, or a build step.
            </li>
          </ul>
        </Section>

        <Section title="Install">
          <p>
            Published and public on npm - one command, nothing to build:
          </p>
          <Code>{`npm install @verdict-protocol/sdk`}</Code>
          <p>
            Package page:{" "}
            <a
              href="https://www.npmjs.com/package/@verdict-protocol/sdk"
              className="underline"
            >
              npmjs.com/package/@verdict-protocol/sdk
            </a>
            . Works the same in a Node script and in a bundled browser app
            (Next.js, Vite, whatever) - it uses <code>@noble/hashes</code> and
            Web Crypto instead of <code>node:crypto</code>, so nothing needs
            polyfilling.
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
          <p>
            <code>rulesHash</code> is yours to define - it&apos;s a sha256 of
            whatever canonical JSON you want to commit to being unable to
            change later. Use the SDK&apos;s own helper so your markets hash
            the same way Verdict&apos;s Market Studio and Receipt page do:
          </p>
          <Code>{`import { rulesHash, type PriceRules } from "@verdict-protocol/sdk";

const rules: PriceRules = {
  version: 1,
  kind: "price",
  question: "Will SOL be above $200 at this time tomorrow?",
  feed_id: "ef0d8b6fda2ceba41da15d4095d1da392a0d2f8ed0c6c7bc0f4cfac8c280b56d",
  comparator: "gt",
  threshold: "20000",      // integer at thresholdExpo
  observation: "pyth",
  end_ts: Math.floor(Date.now() / 1000) + 86_400,
  max_delay_secs: 60,
  max_conf_bps: 50,
  fallback: "void",
};

const { marketId, pmMarket } = await verdict.createPriceMarket({
  creator: wallet.publicKey,
  collateralMint: MOCK_USDC_MINT_DEVNET, // 6 decimals, per pm-AMM
  endTs: BigInt(rules.end_ts),
  name: "SOL > $200 by tomorrow",           // <= 64 bytes
  feedId: SOL_USD_FEED_ID,                  // SOL/USD and BTC/USD are wired so far
  comparator: "gt",                         // "gt" | "gte" | "lt" | "lte"
  threshold: 20000n,                        // integer at thresholdExpo
  thresholdExpo: -2,                        // e.g. cents: 20000 * 10^-2 = $200.00
  maxConfBps: 50,                           // reject prices with wide confidence
  maxDelaySecs: 60n,                        // evidence must land within this window of endTs
  rulesHash: rulesHash(rules),
  resolverRentLamports: 60_000_000n,        // funds the resolver PDA; pm-AMM's init rent
});

// or, for a question nothing on-chain can price automatically:
await verdict.createOptimisticMarket({
  creator: wallet.publicKey,
  collateralMint: MOCK_USDC_MINT_DEVNET,
  endTs: BigInt(Math.floor(Date.now() / 1000) + 86_400),
  name: "Did the event happen as described?",
  rulesHash: rulesHash({
    version: 1,
    kind: "optimistic",
    question: "Did the event happen as described?",
    resolution_source: "https://example.com/the-official-result",
    edge_cases: "If postponed, resolves when it actually happens.",
    end_ts: Math.floor(Date.now() / 1000) + 86_400,
    fallback: "void",
  }),
  resolverRentLamports: 60_000_000n,
});`}</Code>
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

        <Section title="Troubleshooting">
          <ul className="list-disc space-y-2 pl-4">
            <li>
              <strong>&quot;Config not initialized&quot;</strong> from{" "}
              <code>createPriceMarket</code>/<code>createOptimisticMarket</code> -
              only happens if you&apos;ve pointed <code>programId</code> at
              your own fresh deployment of the Verdict program rather than
              the shared devnet one. Against Verdict&apos;s own deployment
              this is already done; you don&apos;t need to call it.
            </li>
            <li>
              <strong>Transaction fails with an account-not-found style
              error</strong> on create - almost always an unfunded signer.
              Every creator/proposer/disputer/juror account pays its own
              rent and fees; airdrop devnet SOL to it first.
            </li>
            <li>
              <strong><code>escalateStale</code> fails</strong> - it only
              works after <code>end_ts + max_delay_secs</code> has actually
              passed and no evidence has been submitted yet. Check{" "}
              <code>getMarket(marketId).status</code> first.
            </li>
            <li>
              <strong>Jury calls rejected</strong> - a juror has to be
              registered (<code>registerJuror</code>) <em>and</em> approved
              by the admin (<code>setJurorApproval</code>) before{" "}
              <code>commitVote</code> will succeed. This MVP uses an
              allowlist, not open registration (see docs/09-decisions-and-risks.md D7).
            </li>
            <li>
              <strong>Revealed vote doesn&apos;t match the commit</strong> -
              <code>revealVote</code> recomputes{" "}
              <code>computeCommitment(marketId, choice, salt, juror)</code>{" "}
              and checks it against what you committed. Save the exact salt
              <code>generateSalt()</code> returned; losing it means you
              can&apos;t reveal.
            </li>
          </ul>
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
