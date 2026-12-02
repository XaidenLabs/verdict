# 07 — SDK and frontend

> This file documents the SDK **as actually shipped** (published on npm as
> `@verdict-protocol/sdk@0.1.x`), not the pre-build plan. If you're touching
> `sdk/src/`, this is the accurate reference - read the source itself
> (`sdk/src/index.ts`, `instructions.ts`, `accounts.ts`) before guessing at a
> method signature, but use this page for the overall shape and the gotchas
> that aren't obvious from types alone.

## SDK (`sdk/`, package `@verdict-protocol/sdk`)

Plain TypeScript, **not** built on an Anchor-generated IDL client. Every
instruction builder in `instructions.ts` hand-encodes the Anchor instruction
discriminator (`sha256("global:<name>")[0..8]`) and account list to match the
Rust `#[derive(Accounts)]` structs byte-for-byte - this is what let the SDK
survive pm-AMM's real devnet binary drifting from its public source
(`docs/09-decisions-and-risks.md` D16/D17): there's no generated client to
regenerate, just instruction builders to fix. Uses `@noble/hashes` + Web
Crypto instead of `node:crypto` throughout
(including `rulesHash` as of 0.1.1), so the exact same code runs in Node and
in a bundled browser app with no polyfills.

### Install and connect

```bash
npm install @verdict-protocol/sdk
```

```ts
import { Connection } from "@solana/web3.js";
import { Verdict } from "@verdict-protocol/sdk";

const verdict = new Verdict(
  new Connection("https://api.devnet.solana.com", "confirmed"),
  wallet, // { publicKey: PublicKey; signTransaction: (tx) => Promise<tx> }
  // optional 3rd arg: programId, if you deployed your own copy of Verdict
);
```

`wallet` is intentionally the minimal shape wallet-adapter, a raw `Keypair`
wrapper, or any other signer already satisfies - no adapter-specific type.

### End-to-end example

```ts
import { Verdict, rulesHash, SOL_USD_FEED_ID, MOCK_USDC_MINT_DEVNET } from "@verdict-protocol/sdk";

const verdict = new Verdict(connection, wallet);

// 1. Create a price market - its rules hash commits to exactly how it settles
const rules = {
  version: 1 as const,
  kind: "price" as const,
  question: "Will SOL be above $200 at 12:00 UTC on Dec 8?",
  feed_id: SOL_USD_FEED_ID.toString("hex"),
  comparator: "gt" as const,
  threshold: "20000",
  observation: "pyth",
  end_ts: Math.floor(Date.parse("2026-12-08T12:00:00Z") / 1000),
  max_delay_secs: 300,
  max_conf_bps: 50,
  fallback: "void",
};
const { marketId } = await verdict.createPriceMarket({
  creator: wallet.publicKey,
  collateralMint: MOCK_USDC_MINT_DEVNET,
  endTs: BigInt(rules.end_ts),
  name: "SOL > $200 by Dec 8",
  feedId: SOL_USD_FEED_ID,
  comparator: rules.comparator,
  threshold: 20000n,
  thresholdExpo: -2,
  maxConfBps: rules.max_conf_bps,
  maxDelaySecs: BigInt(rules.max_delay_secs),
  rulesHash: rulesHash(rules),
  resolverRentLamports: 60_000_000n,
});

// 2. After expiry, post a Pyth update and drive it through (see "Pyth" below)
await verdict.submitPriceEvidence(submitter, marketId, priceUpdateAccount);
await verdict.finalizePrice(marketId); // after the challenge window
await verdict.settle(marketId);        // CPIs pm_amm::resolve_market

// 3. Anyone verifies it, no wallet needed
const receipt = await verdict.getReceipt(marketId);
```

### Client methods

One per on-chain instruction, plus reads:

`createPriceMarket, createOptimisticMarket, submitPriceEvidence, finalizePrice,
escalateStale, proposeOutcome, dispute, finalizeUndisputed, registerJuror,
setJurorApproval, commitVote, revealVote, tally, settleVote, settle
(orchestrator - CPIs pm_amm::resolve_market once a market is Finalized),
nextMarketId, getMarket, getReceipt (alias of getMarket), getJuror, getVote,
listMarkets`.

`settle()` only pushes a **Finalized** market's outcome into pm-AMM - it does
not drive the earlier phases for you (no data/participants to do that with on
its own). Call the specific instruction for whatever phase `getMarket()` says
the market is actually in.

`initializeConfigIx` is the one exception: a raw builder exported from
`instructions.ts` with no `Verdict` client wrapper, since it's one-time admin
setup (set the protocol's bond/challenge/jury parameters), not a per-market
call. Config is already initialized against Verdict's own deployed program -
only relevant if you deploy your own copy of the program.

### Helpers (also exported from the package root)

- `rulesHash(rules)` / `rulesHashHex(rules)` / `canonicalRulesJson(rules)` -
  `rules.ts`. `rules` is a `PriceRules | OptimisticRules` object (exact shape
  in `sdk/src/rules.ts`); the hash is sha256 of the JSON with keys sorted and
  no whitespace, so it's reproducible byte-for-byte anywhere. This is what
  Market Studio hashes at creation and the Receipt page recomputes client-side
  to verify nothing changed.
- `generateSalt()` / `computeCommitment(marketId, choice, salt, juror)` -
  `commitment.ts`. The jury commit-reveal scheme:
  `sha256(market_id_le(8) || choice_byte(1) || salt(32) || juror_pubkey(32))`,
  matching `programs/verdict/src/instructions/jury.rs::compute_commitment`
  exactly. Save the salt you generate - revealing needs the exact bytes back.
- `pda.*` - every PDA the program and its pm-AMM/Metaplex integration derive
  (`pda.ts`): `config`, `vmarket`, `pmMarket`, `yesMint`, `noMint`, `vault`,
  `poolYes`, `poolNo`, `metadata`, `juror`, `vote`, `bondsAuthority`,
  `stakesAuthority`, `associatedTokenAccount`.
- Account decoders - `accounts.ts`: `decodeVerdictMarket`, `decodeConfig`,
  `decodeJuror`, `decodeVote`.
- Constants - `constants.ts`: `VERDICT_PROGRAM_ID`, `PM_AMM_PROGRAM_ID`,
  `MOCK_USDC_MINT_DEVNET`, `SOL_USD_FEED_ID`, `BTC_USD_FEED_ID`, every program
  ID and seed the SDK uses.

There are no pm-AMM trading helpers (deposit/swap/claim) in this package on
purpose - `@verdict-protocol/sdk` is CPI-scoped to resolution only. Trading
YES/NO shares is a direct call to pm-AMM's own instructions.

### Pyth (price markets)

Use `@pythnetwork/hermes-client` (`HermesClient`, needs an API key for live
price data - feed-metadata listing endpoints are free) +
`@pythnetwork/pyth-solana-receiver` to fetch and post a price update whose
`publish_time` falls within `[end_ts, end_ts + max_delay_secs]`. The
`getPriceUpdateAccount` lookup is keyed internally with a `"0x"` prefix on
the feed id hex string - pass `"0x" + feedId.toString("hex")`, not the bare
hex.

SOL/USD feed id: `ef0d8b6fda2ceba41da15d4095d1da392a0d2f8ed0c6c7bc0f4cfac8c280b56d`.
BTC/USD feed id: `e62df6c8b4a85fe1a67db44dc12de5db330f7ac66b72dc658afedf0f4a415b43`
(both exported as `SOL_USD_FEED_ID`/`BTC_USD_FEED_ID`, confirmed 2026-12-02
against Hermes's `/v2/price_feeds` API - see `constants.ts` for the exact
disambiguation against wrapped-asset variants).

Rust-side crate: `pyth-solana-receiver-sdk` (2.0.0, pairs with Anchor 1.0+).
`PriceUpdateV2 { write_authority, verification_level, price_message, posted_slot }`,
where `price_message: PriceFeedMessage` has `feed_id: [u8;32], price: i64,
conf: u64, exponent: i32, publish_time: i64` (plus `prev_publish_time`,
`ema_price`, `ema_conf` - unused by Verdict). Use
`get_price_no_older_than(&clock, max_age_secs, &feed_id)`, which requires
`VerificationLevel::Full`.

## Frontend (`app/`, Next.js App Router + TS + Tailwind)

| Route | Purpose |
|---|---|
| `/` | Landing: problem → five layers → live markets → "for builders" |
| `/studio` | Market Studio: question → structured rules form → canonical JSON + hash preview → edge-case sandbox (slide expiry price, toggle stale/missing oracle, see outcome) → create |
| `/markets` | List with status chips (Open, Awaiting evidence, Proposed, Disputed, Voting, Finalized, Settled) |
| `/markets/[id]` | Status-gated actions (submit evidence, propose, dispute, finalize, execute settlement), rules card, live resolution timeline. Trading YES/NO shares links out to Explorer rather than embedding a swap widget (`docs/09-decisions-and-risks.md` D14) |
| `/jury` | Register/stake, open disputes, commit (salt saved locally + downloadable backup), reveal, rewards |
| `/receipt/[id]` | Public proof: rules JSON + recomputed hash ✓, evidence (Pyth price, publish time, conf), proposal/dispute/votes, all tx links to explorer. No wallet required |
| `/docs` | SDK quickstart, full integration guide for other AMMs (see this file's SDK section above for the same content in more depth) |
| `/changelog` | Build-log timeline, one dated MDX entry per milestone (`changelog/content/*.mdx`) |

Wallets: Solana Wallet Adapter with Solflare and Phantom.
RPC: public devnet (`https://api.devnet.solana.com`), overridable via
`NEXT_PUBLIC_SOLANA_RPC`.
Indexing: read accounts directly with `getProgramAccounts`/`getAccountInfo` -
no indexer, no database. Revisit only if listing gets slow enough to matter.

## Design notes
- The resolution timeline is the hero component. It should make the state
  machine obvious at a glance: each step shows actor, time, tx link.
- The receipt page must work with no wallet connected and be fast to share.
- Every number on screen comes from chain. No placeholders in the demo.
