# 06 — Testing

## Tools
- **LiteSVM** (Rust, `tests/*.rs`): fast, can set the Clock sysvar, loads `.so`
  fixtures. Main test harness.
- **Devnet smoke script** (TS, `scripts/smoke.ts`): runs the full flow against
  real devnet programs. Run after every deploy.

## Fixtures (`fixtures/`)
| File | Source |
|---|---|
| `pm_amm.so` | `anchor build` in `../pm-amm/anchor` (same commit as devnet) |
| `mpl_token_metadata.so` | `solana program dump -u m metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s` |
| `pyth_receiver.so` | `solana program dump -u m rec5EKMGg6MxZYaMdyBfgwp4d5rB9T1VQH5pJv5LtFJ` (ID confirmed 2026-12-02 against pyth-crosschain `pyth_solana_receiver_sdk/src/lib.rs` `declare_id!` and docs.pyth.network/pro/contract-addresses — this is the "Pyth Core" receiver, same address on mainnet and devnet) |
| `price_update_sol.json` | A real `PriceUpdateV2` account dumped from devnet, or a hand-built account with owner = receiver program. Tests rewrite `publish_time`/`price` fields |

Writing a fake `PriceUpdateV2` account directly into LiteSVM (correct owner,
discriminator, `verification_level = Full`) is fine for unit tests. The devnet
smoke test uses real Hermes updates.

## Helper API (build in `tests/common/mod.rs`)
`setup() -> Ctx` (loads programs, creates USDC mint, funds wallets),
`warp_to(ts)`, `create_price_market(...)`, `create_opt_market(...)`,
`deposit`, `swap`, `put_price_update(feed, price, conf, expo, publish_time)`,
`commit(juror, choice, salt)`, `reveal(...)`, `balance(ata)`, `cu_used(tx)`.

## Required tests

**Integration (Day 1)** — `tests/day1_integration.rs`
- [x] create via CPI → `pm_market.authority == resolver PDA`
- [x] resolve before end → error; third-party resolve on pm-AMM → `Unauthorized`
- [x] full lifecycle → claim_winnings pays YES holder

**Creation** — `tests/create_verdict_market.rs`
- [x] end_ts too soon, bad name, bad price rules → errors
- [x] counter increments, ids are unique, rules_hash stored

**Price path** — `tests/price_path.rs`, `tests/escalate_stale.rs`
- [x] evidence before end_ts → `NotExpired`
- [x] wrong feed / unverified / out-of-range publish time / wide conf → errors
- [x] later evidence after first → `NotEarlier`; earlier evidence replaces
- [x] finalize before window → `WindowOpen`; after → correct outcome for Gt/Gte/Lt/Lte incl. equality
- [x] exponent rescaling (feed expo −8 vs threshold expo −2)
- [x] stale price market escalates after `max_delay_secs`; rejects escalating too early

**Optimistic path** — `tests/optimistic_path.rs`
- [x] propose before end → error; bond moved
- [x] undisputed finalize refunds bond
- [x] self-dispute rejected; dispute after window rejected

**Jury** — `tests/jury.rs`
- [x] unapproved juror can't commit; proposer/disputer can't commit
- [x] reveal with wrong salt → `CommitmentMismatch`
- [x] majority YES / majority NO / tie / below quorum → correct outcome + bond flows
- [x] ~~slashing amounts exact (P1)~~ — cut: no slashing implemented (docs/05's
      explicit P0 fallback is "no slashing, majority still paid"); majority
      payout amounts ARE tested exactly, to the cent

**Settlement** — `tests/execute_settlement.rs`
- [x] execute only when Finalized; twice → error
- [x] CU used recorded (docs/03-architecture.md)

43 tests, all passing, zero warnings (verified 2026-12-02 via
`cargo test -p verdict`: 42 plus `btc_usd_market_settles`, added the same day
for the second-feed item below). `execute_settlement_resolves_pm_amm_market_and_sets_settled`
also asserts a second call on an already-`Settled` market fails - folded into
that test rather than a separate one.

- [x] Second price feed (BTC/USD) settles in a test - `btc_usd_market_settles`
      in `tests/price_path.rs`. No program change was needed: `feed_id` was
      always an arbitrary caller-supplied 32 bytes.

**Upstream PR (P1)**: port the lifecycle test into pm-AMM's own repo as a
resolve → claim test they currently lack.
