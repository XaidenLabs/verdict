# 07 — SDK and frontend

## SDK (`sdk/`, package `@verdict-protocol/sdk`)

TypeScript, built on the Anchor-generated Verdict IDL + pm-AMM IDL.

```ts
import { Verdict } from "@verdict-protocol/sdk";

const verdict = new Verdict(connection, wallet); // devnet defaults

// 1. Create a market whose outcome no human can decide
const { marketId, pmMarket } = await verdict.createPriceMarket({
  question: "Will SOL be above $200 at 12:00 UTC on Dec 8?",
  feed: "SOL/USD",
  comparator: "gt",
  threshold: 200,
  endTs: Date.parse("2026-12-08T12:00:00Z") / 1000,
});

// 2. After expiry, anyone settles it
await verdict.settle(marketId); // posts Pyth update, submits evidence, finalizes, executes when windows pass

// 3. Anyone verifies it
const receipt = await verdict.getReceipt(marketId);
```

Methods (one per instruction, plus helpers):
`createPriceMarket, createOptimisticMarket, submitPriceEvidence, finalizePrice,
proposeOutcome, dispute, finalizeUndisputed, registerJuror, commitVote,
revealVote, tally, executeSettlement, settle (orchestrator), getMarket,
getReceipt, listMarkets, rulesHash(rules)`.

Helpers: `canonicalRulesJson(rules)`, `computeCommitment(marketId, choice, salt, juror)`,
`pda.*` for every seed, pm-AMM `trade` helpers (deposit, swap, claimWinnings).

Pyth: use `@pythnetwork/hermes-client` + `@pythnetwork/pyth-solana-receiver`
to fetch and post an update whose `publish_time >= end_ts`.
SOL/USD feed id: `0xef0d8b6fda2ceba41da15d4095d1da392a0d2f8ed0c6c7bc0f4cfac8c280b56d`
(confirmed 2026-12-02 against Pyth's symbols API, `pyth.dourolabs.app/v1/symbols`,
entry `Crypto.SOL/USD`).

Rust crate: `pyth-solana-receiver-sdk` (latest 2.0.0, pairs with Anchor 1.0+).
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
| `/markets/[id]` | Trade (pm-AMM swap), LP, rules card, live resolution timeline, actions (submit evidence, propose, dispute, finalize, settle, claim) |
| `/jury` | Register/stake, open disputes, commit (salt saved locally + downloadable backup), reveal, rewards |
| `/receipt/[id]` | Public proof: rules JSON + recomputed hash ✓, evidence (Pyth price, publish time, conf), proposal/dispute/votes, all tx links to explorer |
| `/docs` | SDK quickstart, integration guide for other AMMs |

Wallets: Solana Wallet Adapter with Solflare and Phantom.
RPC: OrbitFlare free RPC (hackathon partner) with public devnet fallback.
Indexing: read accounts directly with `getProgramAccounts` + events from tx logs.
Add Supabase only if listing gets slow.

## Design notes
- The resolution timeline is the hero component. It should make the state
  machine obvious at a glance: each step shows actor, time, tx link.
- The receipt page must work with no wallet connected and be fast to share.
- Every number on screen comes from chain. No placeholders in the demo.
