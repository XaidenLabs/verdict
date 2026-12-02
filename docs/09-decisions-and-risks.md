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
