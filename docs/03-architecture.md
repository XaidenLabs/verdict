# 03 — Architecture

## Components

```
┌──────────────────────────── Frontend (Next.js) ────────────────────────────┐
│ Market Studio │ Market page (trade via pm-AMM) │ Juror app │ Receipts │ Docs │
└───────┬───────────────────────────┬─────────────────────────┬──────────────┘
        │ @verdict-protocol/sdk (TS)         │ pm-AMM IDL client        │ Hermes (Pyth)
┌───────▼──────────────┐   CPI   ┌──▼──────────────┐         ┌─▼─────────────┐
│ Verdict program      │────────▶│ pm-AMM program  │         │ Pyth receiver │
│ rules, evidence,     │         │ trading, LP,    │         │ PriceUpdateV2 │
│ proposals, jury,     │◀────────┤ claim_winnings  │         │ accounts      │
│ settlement CPI       │  reads  └─────────────────┘         └───────────────┘
└──────────────────────┘
```

Off-chain: a small **keeper script** (TS) that, after `end_ts`, fetches the
Pyth update from Hermes, posts it, calls `submit_price_evidence`, and later
`finalize_price` + `execute_settlement`. Every step is permissionless, so the
keeper is a convenience, not a trust assumption.

## Accounts

All sizes are estimates; use `InitSpace` and let Anchor compute.

### `Config` — PDA `[b"config"]`
| Field | Type | Notes |
|---|---|---|
| admin | Pubkey | Can update params + manage juror allowlist (MVP) |
| bond_mint | Pubkey | USDC (6 decimals) |
| min_proposal_bond | u64 | e.g. 10 USDC on devnet |
| challenge_window_secs | i64 | demo 120, prod 7200 |
| price_challenge_secs | i64 | demo 60, prod 600 |
| commit_secs / reveal_secs | i64 | demo 120 / 120 |
| min_juror_stake | u64 | e.g. 50 USDC |
| jury_quorum | u8 | min reveals for a valid tally, e.g. 3 |
| slash_bps | u16 | e.g. 2000 = 20% of stake |
| resolution_timeout_secs | i64 | no final outcome by end_ts + this → escalate |
| market_counter | u64 | next Verdict market id |
| id_offset | u64 | high base for pm-AMM ids, e.g. 9_000_000_000 |
| allowlist_jurors | bool | true in MVP |

### `VerdictMarket` — PDA `[b"vmarket", market_id.to_le_bytes()]`
| Field | Type | Notes |
|---|---|---|
| market_id | u64 | same id used for pm-AMM market |
| pm_market | Pubkey | pm-AMM Market PDA |
| creator | Pubkey | |
| resolver_bump | u8 | bump of `[b"resolver", market_id]` |
| kind | enum `Price \| Optimistic` | |
| rules_hash | [u8; 32] | sha256 of canonical rules JSON |
| end_ts | i64 | copied from pm-AMM |
| **price rules** (kind = Price) | | |
| feed_id | [u8; 32] | Pyth feed id (SOL/USD) |
| comparator | enum `Gt \| Gte \| Lt \| Lte` | |
| threshold | i64 | in feed exponent units |
| threshold_expo | i32 | |
| max_conf_bps | u16 | reject if conf/price above this |
| max_delay_secs | i64 | evidence must be published within [end_ts, end_ts + max_delay] |
| **state** | | |
| status | enum (see state machine) | |
| evidence_publish_time | i64 | best (earliest) valid Pyth publish time so far |
| evidence_price | i64 | |
| evidence_conf | u64 | |
| evidence_submitter | Pubkey | |
| phase_deadline | i64 | end of current window |
| proposer / proposed_outcome / proposal_bond | | optimistic path |
| disputer / dispute_bond | | |
| final_outcome | enum `Yes \| No` | |
| finalized_at / settled_at | i64 | |
| settle_tx_hint | — | not stored; receipts use events + tx history |

### `Juror` — PDA `[b"juror", authority]`
`authority, stake (u64), active_disputes (u16), approved (bool), votes_cast (u32), slashed_total (u64)`

### `Vote` — PDA `[b"vote", vmarket, juror]`
`commitment [u8;32], revealed (bool), choice (Option<Side>), settled (bool)`

### Dispute tallies live on `VerdictMarket`
`yes_votes u16, no_votes u16, commits u16, reveals u16`

### PDAs owning funds
| PDA | Seeds | Holds |
|---|---|---|
| resolver | `[b"resolver", market_id]` | lamports only (rent payer + pm-AMM authority). System-owned, no data |
| bond vault | ATA of `[b"bonds"]` PDA | proposal + dispute bonds |
| stake vault | ATA of `[b"stakes"]` PDA | juror stakes |

## State machine (`VerdictMarket.status`)

```
                Created (trading open on pm-AMM)
                   │ now >= end_ts
          ┌────────┴──────────────┐
     kind=Price              kind=Optimistic
          │                       │
  submit_price_evidence      propose_outcome (bond)
          ▼                       ▼
     PriceProposed           Proposed ──── window passes ──▶ Finalized
  (others may submit            │ dispute (bond)
   earlier valid price)         ▼
          │ window passes    Voting (commit) ─▶ Revealing ─▶ tally
          ▼                                                  │
      Finalized ◀────────────────────────────────────────────┘
          │ execute_settlement (CPI resolve_market)
          ▼
       Settled

Any non-final state past end_ts + resolution_timeout ──escalate_stale──▶ Proposed-by-fallback
(Price markets with no valid Pyth evidence escalate to the optimistic path.)
```

## Transaction plan and CU budget

| Step | Tx | Expected heavy parts |
|---|---|---|
| create market | 1 tx (+ ComputeBudget 400k) | 4 inits + 2 Metaplex CPIs via pm-AMM |
| submit price evidence | 1 tx after Pyth post (or same tx as `post_update`) | Pyth account checks only |
| finalize | 1 tx | cheap |
| execute_settlement | 1 tx, ComputeBudget 1.4M | pm-AMM `accrue_first` math |

Measured CU (Day 1 LiteSVM test, `programs/verdict/tests/day1_integration.rs`, 2026-12-01):
- create_market: 132,726 (well under the 400k budget)
- settle (resolve_market CPI only, no evidence verification yet): 13,657

These will grow once `settle` does real Pyth/dispute verification in the
same transaction as the resolve CPI — recheck against the 1.4M budget then.

## Security model

- Verdict's resolver PDA is the only pm-AMM authority. Only `execute_settlement`
  signs with it, and only when `status == Finalized`.
- No admin path resolves a market. Admin can only change future-facing params
  and the juror allowlist. (Config changes do **not** affect existing markets'
  windows: copy the relevant params into `VerdictMarket` at creation.)
- Bonds and stakes sit in program-owned vaults; every payout path is tested.
- Price evidence: only `PriceUpdateV2` accounts owned by the Pyth receiver
  program, `verification_level == Full`, matching `feed_id`.
