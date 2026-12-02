# 09 — Decisions and risks

## Decision log

| # | Decision | Why | Revisit if |
|---|---|---|---|
| D1 | Build Verdict (resolution infra), not a trading app | Less crowded; fixes a gap the sponsor's own README names; makes other projects better | — |
| D2 | Integrate pm-AMM via CPI, never fork its core | Credibility with PREDICT; bounty fit; less code to own | Canonical devnet deploy is broken → deploy same commit ourselves |
| D3 | Verdict creates every market it resolves | `Market.authority` must sign init and is immutable | pm-AMM adds `set_authority` |
| D4 | Two-step settlement (finalize, then CPI) | CU limits; pm-AMM math is heavy | Measured CU shows one tx fits comfortably |
| D5 | "Earliest valid Pyth update ≥ end_ts wins" | Rule is objective; challenge window stops cherry-picking | — |
| D6 | One juror = one vote, stake only as skin in the game | Token-weighted voting is the known failure mode | — |
| D7 | MVP jurors are admin-allowlisted; World ID is P2 | World ID proofs don't verify natively on Solana; time | Day 4 done early |
| D8 | Yes/No only; tie or no quorum → proposal stands | pm-AMM has no Void outcome | Upstream adds Void |
| D9 | No admin resolution path at all | It's the whole point | Never |
| D10 | Devnet only | pm-AMM unaudited | Post-hackathon audit |
| D11 | `tally` is single-round (no extend-if-short-quorum); below quorum or a tie both refund both bonds in full, no reward split | Build plan's explicit cut order (05 item 4); the extension round added real complexity (another commit+reveal cycle, re-deriving phase_deadline) for an edge case the demo doesn't need to hit | Ahead of schedule post-submission |
| D12 | No slashing in `settle_vote`; majority jurors are paid their share, minority get nothing beyond that | Build plan's explicit P0 fallback (05 item 3): "pay majority, no slashing." `Juror.slashed_total` exists in state but is never written | Time to add it before judging |
| D13 | Verdict's own `create_market`/`settle` (Day 1 POC) left in place alongside `create_price_market`/`create_optimistic_market`/`execute_settlement` | The Day 1 gate test is a locked-in, permanently-passing milestone (CLAUDE.md Status); replacing it risked nothing and gained nothing this week | If it becomes confusing for a reader, delete `create_market`/`settle` once there's no reason to keep the Day 1 test as a separate artifact |
| D14 | Market page links out to the pm-AMM market on Explorer instead of a built-in swap widget | Verdict only resolves markets — trading YES/NO happens on pm-AMM's own swap instruction, which would need its own TS client (not part of `@verdict-protocol/sdk`, which is CPI-only by design per D2); building a second AMM client was out of scope for the time left before judging | Time remains after P0 frontend is done; pm-AMM ships/points at its own TS client we can import |
| D15 | `@verdict-protocol/sdk` is installed in `app/` from a packed tarball (`sdk/verdict-sdk-0.0.1.tgz`), not `file:../sdk` | Turbopack (Next 16's dev/build bundler) only resolves modules above its detected project root, and `npm install file:../sdk` creates a real symlink that points *outside* `app/` with no monorepo workspace tying the two together - Turbopack refused to resolve it ("Module not found: Can't resolve '@verdict-protocol/sdk'") even after setting `turbopack.root`, while a tarball install copies the package in instead of symlinking it, which Turbopack has no problem with | Repo moves to a real npm/pnpm workspace (root `package.json` with `workspaces`), at which point delete the tarball and go back to `file:../sdk` or a workspace `*` version |
| D16 | `create_price_market`/`create_optimistic_market`'s CPI into pm-AMM's `initialize_market` is hand-built (raw `invoke_signed`, not `pm_amm::cpi::initialize_market`) and takes a new `initial_price_bps: u16` arg plus two new accounts (`pool_yes`, `pool_no`) | Discovered 2026-12-02 while seeding real devnet markets: every `createPriceMarket`/`createOptimisticMarket` call failed with `InstructionDidNotDeserialize` (Anchor error 102) from *inside the pm-AMM CPI*, not from Verdict's own arg parsing. Confirmed empirically (two standalone test transactions, one with the old 3-arg form, one with 4-arg + `pool_yes`/`pool_no`) that the **devnet-deployed pm-AMM binary has drifted from `Mattdgn/pm-amm`'s public `main` branch** (still at commit 3faa955, confirmed via `git fetch origin`) - the deployed program matches the Sprint-20 pooled-AMM shape in `docs/pm_amm.idl.json` instead. Since no matching Rust source is publicly available, the `pm_amm` crate's generated CPI bindings (pinned to 3faa955) can't be regenerated to match; hand-building the instruction against the verified-live account/arg layout was the only option | pm-AMM publishes the Sprint-20 source, at which point switch back to the crate's generated CPI bindings |
| D17 | `fixtures/pm_amm.so` is now a direct dump of the live devnet program (`solana program dump`-equivalent via `getAccountInfo` on its ProgramData account), not built from the local `../pm-amm` checkout; the Day 1 lifecycle test (`day1_integration.rs`) is `#[ignore]`d | Same drift as D16: the local checkout's `deposit_liquidity` and `swap` (the latter removed entirely, replaced by `mint_pair`/`swap_yes_no`/`redeem_pair`) no longer match what's deployed, so LiteSVM tests must run against the real binary to mean anything. Rewriting Day 1's deposit→swap→claim flow for the new pooled-swap shape is a real, separate undertaking; `create_price_market`/`create_optimistic_market`/`execute_settlement`'s own test files already prove the CPI integration against the live binary, making Day 1 redundant for that purpose | Time remains to rewrite Day 1 for the pooled-swap flow, or pm-AMM's public source catches up to what's deployed |

See also: commitment hashing in `04-protocol-spec.md` includes the juror's
own pubkey (`sha256(market_id_le || choice_u8 || salt[32] || juror_pubkey)`) -
an earlier SDK draft omitted it; the program (`jury.rs`) and SDK
(`sdk/src/commitment.ts`) now both implement the spec's version.

## Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| CPI/PDA-as-payer issue in `initialize_market` | Medium | High | Day 1 gate; pre-fund PDA in same tx |
| Anchor 1.0 API differences in CPI code | High | Low | Fix signatures; `declare_program!` fallback |
| Pyth account parsing in LiteSVM | Medium | Medium | Hand-craft `PriceUpdateV2`; use `pyth-solana-receiver-sdk` types |
| CU limit on settlement | Low–Med | Medium | Split txs, ComputeBudget 1.4M |
| pm-AMM payout bug (untested path upstream) | Low–Med | High | Our lifecycle test catches it; report upstream |
| Devnet congestion / RPC limits during demo | Medium | Medium | OrbitFlare RPC; pre-record |
| Solo burnout / scope creep | High | High | Cut order in `05-build-plan.md`; feature freeze Dec 6 |
| Someone else ships the same idea | Medium | Medium | Win on execution: tests, receipts, demo, upstream PR |

## World ID (P2 sketch)
Juror verifies with World ID in the web app → backend checks the proof with
World's verification API → backend signs an attestation `(juror_pubkey,
nullifier_hash)` → `register_juror` checks the ed25519 signature from a known
attester key via the Ed25519 program + instruction sysvar and stores the
nullifier to block duplicates. Be upfront in the README that the attester is a
trusted component in this version.
