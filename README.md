# Verdict

**Trade uncertainty. Settle with certainty.**

Verdict is a resolution layer for prediction markets on Solana. It plugs into
PREDICT's open-source [pm-AMM](https://github.com/Mattdgn/pm-amm) via CPI and
replaces "admin resolves every market" with rules that are committed on-chain
at creation and enforced by a program, never a human key.

> **Devnet only.** pm-AMM is unaudited (its own README says so). Nothing here
> has been audited; do not point real funds at it.

## The problem

Most Solana prediction markets, pm-AMM included, settle with one admin key.
pm-AMM's own README lists this plainly: *"admin-only resolution (no oracle
integration)"*, with oracle integration on its roadmap, unbuilt. Traders have
to trust that whoever holds that key will act honestly, interpret an ambiguous
question fairly, and not simply change their mind after people have traded.

## How it works: five layers

| Layer | What it does | Where it lives |
|---|---|---|
| 1. Compile + commit | A question becomes structured rules (feed, comparator, threshold, timing, fallbacks); their hash is stored on-chain at creation and can never change | Market Studio (frontend) + `create_price_market` / `create_optimistic_market` |
| 2. Auto-settle | Price questions settle from a verified Pyth price update. Anyone can replace a submitted price with an *earlier* valid one during a short window, so cherry-picking the best price doesn't work | `submit_price_evidence`, `finalize_price` |
| 3. Optimistic | Everything else: anyone proposes an outcome with a bond; unchallenged after a window, it's final | `propose_outcome`, `finalize_undisputed` |
| 4. Dispute → human jury | A challenge (matching bond) sends it to staked jurors: one person, one vote, commit-reveal so votes can't be copied | `dispute`, `register_juror`, `commit_vote`, `reveal_vote`, `tally` |
| 5. Receipt | Every settlement keeps its evidence on-chain; a public page recomputes the rules hash and shows exactly why a market paid out the way it did | `execute_settlement` + `/receipt/[id]` |

Settlement into pm-AMM is a CPI signed by Verdict's own resolver PDA, which is
the pm-AMM market's on-chain `authority`. **No human key can resolve a
Verdict-created market**, not even Verdict's own admin key, which exists only
to configure bond/stake parameters and approve jurors (see `docs/03`).

## Architecture

```
                         ┌──────────────────────────┐
  creator ───tx────────▶ │   Verdict program         │
                         │                            │
                         │  Config ──┬─ bond_vault     │  admin: configure params,
                         │  (PDA)    └─ stake_vault    │  approve jurors - never
                         │                              │  resolves anything
                         │  VerdictMarket (PDA, per     │
                         │  market_id) ─── state      │
                         │   machine: Created →        │
                         │   …→ Finalized → Settled    │
                         │                              │
                         │  resolver (PDA, per          │
                         │  market_id) ─────────────┐   │
                         └──────────────────────────┼───┘
                                                     │ CPI, signed by
                                                     │ the resolver PDA
                                                     ▼
                         ┌──────────────────────────────┐
                         │   pm-AMM program (third-party) │
                         │   Market.authority = resolver   │
                         │   (set once, at init, never      │
                         │   changeable)                     │
                         └──────────────────────────────┘
                                                     ▲
                                                     │ Pyth price update /
                                                     │ jury vote / proposal
                         ┌──────────────────────────┴───┐
                         │  Pyth receiver  │  Jurors (staked,  │
                         │  (price path)   │  commit-reveal)   │
                         └─────────────────┴───────────────────┘
```

The resolver PDA is what makes "no human key can resolve a market" literally
true: it's system-owned, holds no admin authority of its own, and the only
instruction that can make it sign a CPI is `execute_settlement`, which
requires `VerdictMarket.status == Finalized` - a state only the price path,
the optimistic path, or a jury tally can reach. Full account/PDA/state-machine
detail: `docs/03-architecture.md`.

## What was built during this hackathon (Dec 1–8, 2026)

Everything in `programs/verdict/`, `sdk/`, and `app/` is new. `pm-AMM` itself
is a third-party, MIT-licensed, unmodified dependency; Verdict never forks or
edits its on-chain code, only calls it via CPI (see `docs/09` decision D2).

- **On-chain program** (Anchor, Rust): every instruction in `docs/04-protocol-spec.md`,
  covering config, both market-creation paths, the Pyth price path, the optimistic
  bonded-proposal path, the full commit-reveal jury path, and settlement.
  **43 LiteSVM tests, all green, zero compiler warnings**, run against the
  real compiled pm-AMM binary (not a mock).
- **TypeScript SDK** (`@verdict-protocol/sdk`): real `TransactionInstruction` builders
  and account decoders for all 16 instructions, PDA derivation, the canonical
  rules-hashing scheme, and the jury commit-reveal scheme; every byte layout
  matches what the Rust tests already proved against the deployed program.
- **Frontend** (Next.js): a landing page, Market Studio (rules form with a
  live canonical-JSON/hash preview and a wired create button), a market list
  and detail page with a real, status-driven resolution timeline and action
  buttons, a Jury page (register, stake, commit with a downloadable salt
  backup, reveal), and a Receipt page that recomputes the rules hash
  client-side against the on-chain commitment, with no wallet required.

## What's not finished yet

- **Frontend on Vercel**: the app runs locally against real devnet data
  (see "Run it locally" below); it isn't deployed to a public URL yet.
- Trading YES/NO shares: Verdict only resolves a market; the Market page links
  out to the underlying pm-AMM market on Explorer rather than embedding a
  second AMM client (`docs/09` decision D14).
- Slashing in `settle_vote` and a quorum-extension round in `tally`, both
  explicit, documented cuts from the build plan's own stated fallback order
  (`docs/09` decisions D11/D12), not oversights.

## Known limitations

- pm-AMM has no Void/Invalid outcome, only Yes/No (`docs/09` D8).
- MVP jurors are admin-allowlisted, not permissionlessly open; a World ID-based
  design is sketched in `docs/09` for later.
- No slashing yet (majority jurors are paid, minority jurors simply aren't).

## Repo layout

```
verdict/
  programs/verdict/   Anchor program (Rust) - state, instructions, LiteSVM tests
  sdk/                 @verdict-protocol/sdk - TypeScript client (instruction builders, PDAs, hashing)
  app/                 Next.js frontend
  docs/                Specs: architecture, protocol spec, build plan, decisions
  fixtures/            Compiled pm_amm.so and mpl_token_metadata.so used by the tests
```

## Run it locally

```bash
# On-chain program tests (LiteSVM - no validator needed)
cd programs/verdict && cargo test -p verdict -- --nocapture

# SDK
cd sdk && npm install && npm run build

# Frontend
cd app && npm install && npm run dev
```

Deploying to devnet (once you have a funded keypair; program deploys cost a
few SOL):

```bash
solana program deploy target/deploy/verdict.so \
  --program-id target/deploy/verdict-keypair.json -u devnet
```

Full toolchain notes (platform-tools version pinning, the exact
`cargo-build-sbf` invocation, and why) are in `docs/10-toolchain-notes.md`.

## Tests

**43 LiteSVM integration tests**, covering every instruction and its
documented error cases (`docs/06-testing.md` has the full checklist), plus
native unit tests for the Pyth price-rescaling math. Run them with:

```bash
cargo test -p verdict --test day1_integration -- --nocapture
cargo test -p verdict --lib
```

(and the other integration test files under `programs/verdict/tests/`;
`cargo test -p verdict` runs all of them.)

## Live links

- Program: [`7V8txr6QSyTcLnan1Mz3YSNgAn84NPg8sZfssTYoZjZJ`](https://explorer.solana.com/address/7V8txr6QSyTcLnan1Mz3YSNgAn84NPg8sZfssTYoZjZJ?cluster=devnet) on devnet
- Settled price market (real Pyth SOL/USD evidence, outcome Yes): market id `9100000001`
- Disputed market, full jury path (proposer proposed Yes, disputed, jury voted 2 No / 1 Yes, overturned to No): market id `9100000002`

Both render on `/receipt/[id]` and `/markets/[id]` - run the app locally
(see below) until the frontend has a public URL (Vercel deploy is next).

## Security

- **Devnet only.** pm-AMM is unaudited; Verdict itself has not been audited.
- Verdict integrates with pm-AMM purely via CPI and never modifies its
  on-chain code (`docs/09` D2).
- No admin resolution path exists anywhere in the program; admin only
  configures parameters and approves jurors (`docs/09` D9).

## Credits

[pm-AMM](https://github.com/Mattdgn/pm-amm) by PREDICT, MIT-licensed,
used unmodified via CPI. Pyth Network for price feeds. Built for Solana's
"Perps and Prediction Markets" hackathon.
