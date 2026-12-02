# CLAUDE.md — Verdict

> Handoff file for Claude Code. Read this first, every session. Then read the doc
> for whatever you are working on in `docs/`. Keep the **Status** section current:
> update it at the end of every session.

## What we are building

**Verdict** is a resolution layer for prediction markets on Solana. It plugs into
PREDICT's open-source **pm-AMM** (`Mattdgn/pm-amm`) and replaces its
"admin-only resolution" with program-enforced rules:

1. **Compile + commit:** market rules are structured, hashed and stored on-chain
   at creation. Nobody can change them later.
2. **Auto-settle:** price questions settle from Pyth, with an "earliest valid
   price wins" challenge.
3. **Optimistic:** other questions settle through a bonded proposal and a
   challenge window.
4. **Dispute → human jury:** challenged proposals go to staked jurors who vote
   one person, one vote (commit-reveal), with slashing.
5. **Receipt:** every settlement has a public, verifiable proof of why it paid out.

Pitch line: *"Trade uncertainty. Settle with certainty."*

- Hackathon: Solana "Perps and Prediction Markets", hackathons.solana.com
- **Deadline: Tue Dec 8 2026, 4:00 PM ET = 10:00 PM WAT.** Submit by **6 PM WAT**.
- Bounty target too: "Best use of the pm-AMM by PREDICTSpark".
- Team: Alfred (solo, writes all Rust/Anchor), using Claude Code throughout.
- Alfred's machine has Rust, Solana CLI and Anchor installed and working. Run
  builds and tests locally; don't stop to ask before running them.

## Non-negotiables

- **Do not modify pm-AMM's on-chain code for the core product.** Verdict
  integrates through CPI only. (Upstream PRs for tests are a separate, optional
  deliverable — see `docs/05-build-plan.md`.)
- **Verdict must create every market it resolves.** pm-AMM's `Market.authority`
  is set at `initialize_market`, has to sign that call, and can never be changed.
  So Verdict calls `initialize_market` via CPI with its resolver PDA as authority.
- **Never fake anything.** No mocked transactions, no inflated user counts, no
  "AI decides the outcome". AI may *suggest* rules in the UI; it never touches funds.
- **Devnet only.** pm-AMM is unaudited. Say so in the README.
- **Every on-chain instruction gets a LiteSVM test** before the next one starts.
- Scope discipline: P0 before P1 before P2 (see `docs/05-build-plan.md`). Ask
  Alfred before adding anything not in the docs.

## Verified facts about pm-AMM (read from source, commit `3faa955`)

Full detail: `docs/02-pm-amm-integration.md`.

- Repo: https://github.com/Mattdgn/pm-amm (MIT). Anchor **1.0.1**, Solana **3.0.14**.
- Devnet program ID: `8V872cTKfH1gC5zBvQhrQN2DXSmRNokPPjPsBE46MZNj`
  (localnet ID in their Anchor.toml: `Nyt82Pzqk3hvRJs8AHq4udenFQLAM9z99JSGh1aqhLA`).
- Devnet mock USDC mint (from their CLAUDE.md): `8m8VRDdvuxE4MQZBX8RqKMpuwqBYTQiME7n85Mw73j6A`.
- `resolve_market` only checks `market.authority == signer.key()`, `!resolved`,
  and `now >= end_ts`. A PDA signing via `invoke_signed` passes.
- `initialize_market(market_id: u64, end_ts: i64, name: String)`:
  `authority` is `#[account(mut)] Signer` **and the rent payer** for 4 inits
  (market, yes_mint, no_mint, vault) + 2 Metaplex metadata accounts.
  → The resolver PDA must be **system-owned, zero data, and pre-funded** with
  enough lamports (budget ~0.05 SOL; measure in tests).
- Requires the **Metaplex Token Metadata** program
  (`metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s`). In LiteSVM you must load its
  `.so` (dump from mainnet with `solana program dump`).
- Seeds: market `[b"market", market_id.to_le_bytes()]`, yes mint
  `[b"yes_mint", market]`, no mint `[b"no_mint", market]`, vault
  `[b"vault", market]`, LP position `[b"lp", market, owner]` (check `state.rs`).
- `market_id` is a **global namespace** in pm-AMM: anyone can take an id first.
  Verdict picks ids from its own counter in a high range and retries on collision.
- `Side` enum is `Yes | No` only. **There is no Invalid/Void outcome.**
- `end_ts` must be > now + 300 s. Collateral mint must have 6 decimals.
  Name: 1–64 bytes.
- Their TS tests budget **1.4M CU** for swap/deposit. Resolution runs
  `accrual::accrue_first` (heavy math). → Split settlement into two transactions
  (our verification, then a separate CPI). Never put Pyth verification and the
  resolve CPI in one instruction.
- Their resolve → claim happy path is **never exercised** in their TS tests
  (localnet can't warp time; the test also calls `initializeMarket` with the old
  2-arg signature). We test it with LiteSVM clock warping.
- Crate exposes a `cpi` feature. Two ways to call it:
  (a) path/git dependency `pm_amm = { features = ["cpi"] }` (needs matching
  Anchor version), or (b) `declare_program!(pm_amm)` with the IDL at
  `idls/pm_amm.json` (copy in `docs/pm_amm.idl.json`). Prefer (b) if (a) fights you.

## Repo layout (actual)

```
verdict/
  CLAUDE.md                  ← this file
  Anchor.toml
  Cargo.toml                 ← workspace root (members = ["programs/verdict"])
  programs/verdict/
    Cargo.toml
    src/lib.rs                ← instruction entrypoints (create_market, settle so far)
    tests/day1_integration.rs ← LiteSVM Rust tests MUST live here, not /tests at
                                 repo root — Cargo only discovers integration
                                 tests inside the package directory.
  fixtures/                  ← pm_amm.so, mpl_token_metadata.so (real compiled/dumped binaries)
  idls/pm_amm.json
  sdk/                       ← @verdict-protocol/sdk (TypeScript) — scaffolded
  app/                       ← Next.js frontend — scaffolded, landing + changelog + studio live
  docs/                      ← specs (source of truth)
```

`programs/verdict/src/lib.rs` **compiles and passes the Day 1 LiteSVM test.**
It's still Day 1 scope only (create_market + settle, no rules state yet,
`settle`'s outcome is caller-supplied — real Pyth/dispute verification is a
later instruction, not a rewrite of this one).

Two real API differences from what the original proof-of-concept assumed
(Anchor resolved to 1.2.2 in this workspace, not 1.0.1, because pm_amm and
verdict share one dependency graph and "1.0" allows it):
- `Context<CreateMarket>` — one lifetime, not four.
- `CpiContext::new`/`new_with_signer` take the program's `Pubkey` (`.key()`),
  not an `AccountInfo`.

## Commands (confirmed working, 2026-12-01)

```bash
# toolchain — anchor-cli built from source at v1.0.1 (avm's prebuilt binary
# download kept failing; building from source worked):
avm install 1.0.1 --from-source && avm use 1.0.1

# Building for the SBF target needs platform-tools v1.52 (what Solana CLI
# 3.1.10 actually declares), NOT the v1.51 anchor-cli falls back to when it
# can't reach GitHub's release API. Mismatch shows up as cascading
# "feature `edition2024` is required" errors on crates like az/base64ct/
# wincode-derive, because v1.51 bundles cargo 1.84 (pre-edition2024) while
# the crates.io versions pm-AMM's committed Cargo.lock points at now need
# cargo 1.85+. v1.52 bundles cargo 1.89 — fixes all of it at once.
#
# If avm/cargo-build-sbf's own downloader times out on the ~450MB platform-tools
# tarball (it did, repeatedly, in this sandbox), download it directly and
# place it in the cache cargo-build-sbf expects:
#   https://github.com/anza-xyz/platform-tools/releases/download/v1.52/platform-tools-osx-x86_64.tar.bz2
#   -> extract into ~/.cache/solana/v1.52/platform-tools/
#
# Invoke the 3.1.10 release's own cargo-build-sbf directly (don't rely on
# `active_release`, which Anchor's own agave-install may have switched to
# match Anchor.toml's solana_version = "3.0.14" — that release only knows
# about the older v1.51 platform-tools):
PM_AMM_CARGO_BUILD_SBF=~/.local/share/solana/install/releases/3.1.10/solana-release/bin/cargo-build-sbf

cd ../pm-amm/anchor/programs/pm_amm && $PM_AMM_CARGO_BUILD_SBF
# -> copy target/deploy/pm_amm.so to verdict/fixtures/pm_amm.so

cd ../../../verdict/programs/verdict && $PM_AMM_CARGO_BUILD_SBF
# -> target/deploy/verdict.so

# Verdict's own Cargo.lock needed `fixed` pinned to 1.28.0 (matches pm-amm's
# working version; the default-resolved 1.31.0 needs rustc 1.93, newer than
# what even v1.52 bundles): cargo update -p fixed --precise 1.28.0

solana program dump -u m metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s fixtures/mpl_token_metadata.so

cargo test -p verdict --test day1_integration -- --nocapture   # LiteSVM test (runs on the host, not through cargo-build-sbf)

# After any change to sdk/src/*: rebuild the SDK, then regenerate and
# reinstall the tarball app/ uses (see docs/09 D15 for why it's a tarball,
# not `file:../sdk` - Turbopack won't resolve a symlink that escapes app/):
cd sdk && npm run build && npm pack --pack-destination . && cd ../app && npm install ../sdk/verdict-sdk-0.0.1.tgz
```

## Docs index

| File | Read when |
|---|---|
| `docs/01-overview.md` | You need the why: problem, positioning, judging strategy |
| `docs/02-pm-amm-integration.md` | Touching anything that calls pm-AMM |
| `docs/03-architecture.md` | Accounts, PDAs, state machine, CU budgets |
| `docs/04-protocol-spec.md` | Implementing any instruction (exact rules + errors) |
| `docs/05-build-plan.md` | Deciding what to do next (P0/P1/P2, day plan) |
| `docs/06-testing.md` | Writing tests (required test list) |
| `docs/07-sdk-and-frontend.md` | SDK and Next.js app |
| `docs/08-demo-and-submission.md` | Demo video, README, submission form |
| `docs/09-decisions-and-risks.md` | Before changing a design decision |

## Working style for Claude Code

- One instruction at a time: spec → implement → LiteSVM test → green → commit.
- Small commits, message format `feat(verdict): propose_outcome + tests`.
- After any change to accounts or instructions, regenerate the IDL and update
  `sdk/` types.
- When a fact about pm-AMM matters, read its source in `../pm-amm` instead of
  guessing. If it contradicts this file, fix this file.
- When stuck for more than ~30 minutes on toolchain issues, stop and tell Alfred
  what's blocking, with the exact error.

## Status (update every session)

- [x] **Day 1 gate:** LiteSVM test passes: Verdict `create_market` (CPI) →
      deposit → swap → warp clock → `settle` (CPI) → `claim_winnings` pays out.
      Measured CU: create_market 132,726 / settle 13,657 (see `docs/03-architecture.md`).
      GO confirmed as a demonstrated fact, not just a code-reading claim.
- [x] **On-chain program complete.** Every P0/P1 instruction from
      `04-protocol-spec.md` is implemented and tested: `initialize_config`,
      `create_price_market`, `create_optimistic_market`,
      `submit_price_evidence`, `finalize_price`, `propose_outcome`,
      `dispute`, `finalize_undisputed`, `execute_settlement`,
      `register_juror`, `set_juror_approval`, `commit_vote`, `reveal_vote`,
      `tally`, `settle_vote`, `escalate_stale` - plus the Day 1 `create_market`/
      `settle` pair, kept as-is (D13 in `09-decisions-and-risks.md`).
      **43 LiteSVM tests, all green, zero warnings.** Cut per the build
      plan's own stated fallbacks: no slashing (D12), no quorum-extension
      round (D11) - see docs/09 for both.
      `programs/verdict/src/` is split into `state.rs` / `errors.rs` /
      `constants.rs` / `events.rs` / `pyth.rs` / `instructions/*.rs`.
- [x] **SDK complete against the real program.** `@verdict-protocol/sdk` has real
      `TransactionInstruction` builders and account decoders for all 16
      instructions (`sdk/src/instructions.ts`, `accounts.ts`), PDA helpers,
      canonical rules hashing, and the jury commit-reveal scheme - every
      account order and byte layout copied verbatim from the Rust
      `#[derive(Accounts)]` structs the test suite already proves against the
      compiled program. Builds clean (`npm run build`), no devnet program ID
      needed to verify this (PDA derivation + ix encoding is pure, tested
      with `node -e` smoke checks).
      Not published to npm - installed into `app/` from a packed tarball
      (`sdk/verdict-sdk-0.0.1.tgz`), not `file:../sdk`, because Turbopack
      won't resolve a symlink that escapes `app/`'s directory (see
      `docs/09-decisions-and-risks.md` D15 for the regenerate-after-changes
      command).
      Uses `@noble/hashes` + Web Crypto instead of `node:crypto`, since the
      same code runs in the browser and Turbopack doesn't polyfill Node's
      `crypto` module - this was a real, shipped bug
      (`buf.writeBigUInt64LE is not a function`) until fixed.
- [x] **Frontend wired to the real SDK**, not placeholders: wallet-adapter
      (Phantom/Solflare) in the root layout; `/markets` and `/markets/[id]`
      read real on-chain state via `getProgramAccounts`/`getAccountInfo` (no
      indexer) and `/markets/[id]` has status-gated action buttons (submit
      evidence, propose/dispute/finalize, execute settlement) that build and
      send real transactions; `/studio`'s create button actually calls
      `createPriceMarket`/`createOptimisticMarket`; `/jury` supports
      register/stake, commit (salt saved locally + downloadable JSON
      backup), and reveal; `/receipt/[id]` recomputes the rules hash
      client-side against the on-chain commitment with no wallet required.
      Verified by running the dev server and reading back real page content
      (empty states are honest - nothing is seeded yet, see next item).
      Still open, deliberately: a pm-AMM swap widget (links to Explorer
      instead - `docs/09` D14), the landing page's `/changelog` route, and
      polish passes once there's real devnet data to point the UI at.
- [x] **BTC/USD added as a second price feed** (`docs/05` P1 item) - the
      program never hardcoded SOL/USD (`feed_id` was always an arbitrary
      caller-supplied 32 bytes), so this was a pure SDK + Studio UI change
      plus the `btc_usd_market_settles` LiteSVM test (43 tests total now).
- [x] **Deployed to devnet and live.** Program id
      `7V8txr6QSyTcLnan1Mz3YSNgAn84NPg8sZfssTYoZjZJ`, confirmed executable.
      `solana program deploy`/`upgrade` themselves don't work from this
      sandbox (the CLI's Rust HTTP client got a blanket 400 on every RPC
      call, including against mainnet - curl and `@solana/web3.js` against
      the exact same endpoint work fine, so it's an environment-specific
      block on that one binary). Deployed instead via a hand-rolled BPF
      Upgradeable Loader v3 script using `@solana/web3.js` directly
      (create+write a buffer in ~900-byte chunks, paced to stay under the
      public RPC's rate limit, then `DeployWithMaxDataLen`/`Upgrade`) -
      validated against a throwaway buffer first before committing to the
      real ~580KB program. Later upgraded in place once a real integration
      bug surfaced (see next item).
- [x] **Found and fixed a real pm-AMM integration bug while seeding.** The
      devnet-deployed pm-AMM binary has drifted from `Mattdgn/pm-amm`'s
      public `main` (still at commit 3faa955, confirmed via `git fetch`) -
      `initialize_market` needs a 4th `initial_price_bps: u16` arg and two
      more accounts (`pool_yes`, `pool_no`) that commit doesn't have.
      `create_price_market`/`create_optimistic_market` now hand-build that
      CPI via `invoke_signed` against the verified-live interface instead
      of the stale generated bindings; `fixtures/pm_amm.so` is now a direct
      dump of the live devnet binary. See `docs/09-decisions-and-risks.md`
      D16/D17. 42 active + 1 `#[ignore]`d LiteSVM test (Day 1's old
      deposit/swap flow uses pm-AMM instructions that don't exist anymore),
      all green against the real binary.
- [x] **Devnet demo markets seeded - for real.** One price market
      (id `9100000001`) settled end-to-end from a real Pyth SOL/USD price
      update (fetched from Hermes with a user-supplied API key, posted via
      `@pythnetwork/pyth-solana-receiver`, submitted as evidence, finalized,
      settled) - outcome Yes. One optimistic market (id `9100000002`) went
      through a real dispute: proposer proposed Yes (dishonestly), disputer
      disputed, three real jurors registered/got approved/committed/
      revealed (2 No, 1 Yes), `tally` overturned the lie to No, settled.
      Both verified rendering correctly on `/markets`, `/markets/[id]`, and
      `/receipt/[id]` against the live devnet RPC.
- [x] README and `/docs` integration guide written (root `README.md`,
      `app/app/docs/page.tsx`) - both reference only things that actually
      exist and work today; the README's "Live links" section still needs
      the real market/receipt links filled in now that they exist.
- [ ] Get 2-3 hackathon teams to integrate — not something I can do myself
- [ ] Upstream PR to pm-AMM (P1, optional) — opening a PR on someone else's
      public repo is the kind of action that needs Alfred's explicit go-ahead
      first, not something to do unprompted
- [ ] Frontend on Vercel — needs Alfred's Vercel account
- [ ] Demo video
- [ ] Submitted

Last updated: 2026-12-02 — deployed to devnet (program id
`7V8txr6QSyTcLnan1Mz3YSNgAn84NPg8sZfssTYoZjZJ`), found and fixed a real
pm-AMM interface drift (docs/09 D16/D17), seeded and verified two real
markets end-to-end (one Pyth-settled price market, one jury-disputed
optimistic market). Next: Vercel deploy (Alfred's account), demo video,
submission, and optionally getting other teams to integrate / an upstream
PR to pm-AMM.
