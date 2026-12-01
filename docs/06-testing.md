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

**Integration (Day 1)**
- [ ] create via CPI → `pm_market.authority == resolver PDA`
- [ ] resolve before end → error; third-party resolve on pm-AMM → `Unauthorized`
- [ ] full lifecycle → claim_winnings pays YES holder

**Creation**
- [ ] end_ts too soon, bad name, bad price rules → errors
- [ ] counter increments, ids are unique, rules_hash stored

**Price path**
- [ ] evidence before end_ts → `NotExpired`
- [ ] wrong feed / unverified / out-of-range publish time / wide conf → errors
- [ ] later evidence after first → `NotEarlier`; earlier evidence replaces
- [ ] finalize before window → `WindowOpen`; after → correct outcome for Gt/Gte/Lt/Lte incl. equality
- [ ] exponent rescaling (feed expo −8 vs threshold expo −2)

**Optimistic path**
- [ ] propose before end → error; bond moved
- [ ] undisputed finalize refunds bond
- [ ] self-dispute rejected; dispute after window rejected

**Jury**
- [ ] unapproved juror can't commit; proposer/disputer can't commit
- [ ] reveal with wrong salt → `CommitmentMismatch`
- [ ] majority YES / majority NO / tie / below quorum → correct outcome + bond flows
- [ ] slashing amounts exact (P1)

**Settlement**
- [ ] execute only when Finalized; twice → error
- [ ] CU used recorded

**Upstream PR (P1)**: port the lifecycle test into pm-AMM's own repo as a
resolve → claim test they currently lack.
