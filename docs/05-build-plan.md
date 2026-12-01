# 05 — Build plan

Solo Rust dev (Alfred) + Claude Code. Deadline **Dec 8, 10:00 PM WAT**;
internal submit target **Dec 8, 6:00 PM WAT**.

## Priorities

**P0 — the product doesn't exist without these**
1. Day 1 integration proof (`02-pm-amm-integration.md`)
2. `initialize_config`, `create_price_market`, `create_optimistic_market`
3. Price path: `submit_price_evidence`, `finalize_price`
4. Optimistic path: `propose_outcome`, `dispute`, `finalize_undisputed`
5. Jury: `register_juror`, `set_juror_approval`, `commit_vote`, `reveal_vote`, `tally`
6. `execute_settlement`
7. Devnet deploy + keeper script + SDK + frontend (Studio, market page, juror app, receipt)
8. Demo video, README, submission

**P1 — ship if on schedule**
- `settle_vote` with slashing and rewards, `withdraw_stake`, `escalate_stale`,
  `update_config`
- Upstream PR to pm-AMM: LiteSVM resolve → claim tests
- Second price feed (BTC/USD)

**P2 — only if ahead**
- World ID verification for jurors (off-chain proof check → signed attestation)
- Upstream PR proposing a Void outcome for pm-AMM
- AI-assisted rule drafting in Market Studio (suggests fields, never decides)

## Day by day

| Day | Alfred + Claude Code (on-chain) | Frontend/SDK (Claude) | Done when |
|---|---|---|---|
| **Tue Dec 1** | Toolchain, build pm-AMM, fixtures, Day 1 LiteSVM test | Repo scaffold, SDK skeleton, Next.js shell | Day 1 test green |
| **Wed Dec 2** | Config + both create instructions + Pyth price path, all tested | Market Studio (form → rules JSON → hash preview) | Price market settles in LiteSVM with a real Pyth `PriceUpdateV2` fixture |
| **Thu Dec 3** | Optimistic path + `execute_settlement`; first devnet deploy | Market page: trade on pm-AMM, status timeline | Optimistic market settles on devnet |
| **Fri Dec 4** | Jury: register/commit/reveal/tally (+ settle_vote if time) | Juror app (commit stores salt locally, reveal) | Full dispute settles in LiteSVM and devnet |
| **Sat Dec 5** | Fallbacks, edge-case tests, CU measurements, keeper script | Receipt page, SDK docs + 5-line example | All P0 green; devnet demo markets seeded |
| **Sun Dec 6** | Bug fixes, upstream PR to pm-AMM, final devnet deploy | Polish, README, architecture diagram, landing | Feature freeze 11 PM |
| **Mon Dec 7** | Record demo video (script in `08-…`) | Edit video, finalize copy | Video uploaded |
| **Tue Dec 8** | Submit by 6 PM WAT; verify links | Final checks | Submitted |

## Cut order if behind (cut from the top)
1. P2 items
2. Second feed, `update_config`
3. Slashing (keep majority rewards)
4. Extra quorum round (single round only)
5. Keeper script (call steps manually in the demo)

**Never cut:** the Day 1 path, the dispute demo, receipts, tests, the video.

## Definition of done for an instruction
- Implemented per `04-protocol-spec.md`
- Happy path + every listed error has a LiteSVM test
- IDL regenerated, SDK method added
- `CLAUDE.md` status updated
