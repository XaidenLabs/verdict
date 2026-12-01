# 04 — Protocol spec (instruction by instruction)

Conventions: all times are unix seconds from the `Clock` sysvar. All token
amounts are USDC base units (6 decimals). `P0` = must ship, `P1` = should ship,
`P2` = stretch.

---

## Admin

### `initialize_config(params)` — P0
- Signer: deployer → becomes `admin`.
- Creates `Config`, bond vault, stake vault.

### `update_config(params)` — P1
- Signer: `admin`. Only affects markets created afterward (params are copied
  into each `VerdictMarket` at creation).

### `set_juror_approval(juror, approved: bool)` — P0 (MVP allowlist)
- Signer: `admin`. Only used while `config.allowlist_jurors == true`.
- P2: replace with a World ID attestation check (see `09-decisions-and-risks.md`).

---

## Market creation

### `create_price_market(args)` — P0
Args: `end_ts, name, feed_id, comparator, threshold, threshold_expo,
max_conf_bps, max_delay_secs, rules_hash, resolver_rent_lamports`.

1. `market_id = config.id_offset + config.market_counter`; increment counter.
2. Validate: `end_ts > now + 300`, `name` 1–64 bytes, `max_delay_secs` in
   [10, 3600], `max_conf_bps` in [1, 1000].
3. Init `VerdictMarket` (kind = Price, status = Created, copy config windows).
4. `system_program::transfer(creator → resolver PDA, resolver_rent_lamports)`.
5. CPI `pm_amm::initialize_market(market_id, end_ts, name)` with the resolver
   PDA as `authority`, signed with `[b"resolver", id, bump]`.
6. Emit `MarketCreated { market_id, pm_market, kind, rules_hash, end_ts }`.

Errors: `InvalidEndTs`, `InvalidName`, `InvalidPriceRules`.

### `create_optimistic_market(args)` — P0
Same as above with kind = Optimistic and no price fields. `rules_hash` covers
the full question text, resolution source description, and edge-case clauses.

**Rules hash:** sha256 of the canonical JSON (keys sorted, no whitespace) of:
```json
{"version":1,"question":"...","kind":"price","feed_id":"0x...","comparator":"gt",
 "threshold":"200.00","observation":"first Pyth update with publish_time >= end_ts",
 "end_ts":1765195200,"max_delay_secs":60,"max_conf_bps":50,
 "fallback":"no valid evidence by end_ts+max_delay -> optimistic path"}
```
The JSON is stored off-chain (repo `markets/` folder or Supabase) and shown on
the receipt page, which recomputes the hash client-side.

---

## Price path

### `submit_price_evidence()` — P0
Accounts: `vmarket`, `price_update: Account<PriceUpdateV2>` (Pyth receiver), `submitter`.

Checks:
- `vmarket.kind == Price`, `now >= end_ts`, status ∈ {Created, PriceProposed}.
- If status == PriceProposed: `now < phase_deadline`.
- `price_update.verification_level == Full`.
- `price_message.feed_id == vmarket.feed_id`.
- `end_ts <= publish_time <= end_ts + max_delay_secs`.
- `conf * 10_000 <= |price| * max_conf_bps`.
- If evidence already exists: new `publish_time` must be **strictly earlier**.

Effects: store price/conf/publish_time/submitter. If first evidence:
status = PriceProposed, `phase_deadline = now + price_challenge_secs`.

Why "earliest wins": the rule is "first update at or after end_ts". A
submitter could cherry-pick a later favorable price; anyone can override with
an earlier valid one during the window. The final evidence is the earliest
one anyone could find.

Errors: `WrongMarketKind`, `NotExpired`, `WindowClosed`, `UnverifiedPrice`,
`FeedMismatch`, `PublishTimeOutOfRange`, `ConfidenceTooWide`, `NotEarlier`.

### `finalize_price()` — P0
- Permissionless. `status == PriceProposed && now >= phase_deadline`.
- Outcome = compare(evidence_price (rescaled to threshold_expo), comparator, threshold).
  Ties use the comparator literally (`Gt` → equal is NO).
- status = Finalized, `final_outcome` set. Emit `MarketFinalized`.

### No valid evidence
If `now > end_ts + max_delay_secs` and status == Created, `escalate_stale`
(below) moves the market to the optimistic path.

---

## Optimistic path

### `propose_outcome(outcome: Side)` — P0
- `kind == Optimistic` (or escalated), `now >= end_ts`, status == Created.
- Transfer `min_proposal_bond` from proposer to bond vault.
- status = Proposed, `phase_deadline = now + challenge_window_secs`.

### `finalize_undisputed()` — P0
- Permissionless. status == Proposed, `now >= phase_deadline`.
- Refund proposer bond. status = Finalized, `final_outcome = proposed_outcome`.

### `dispute()` — P0
- status == Proposed, `now < phase_deadline`, disputer ≠ proposer.
- Transfer equal bond. status = Voting, `phase_deadline = now + commit_secs`.

---

## Jury

### `register_juror(stake: u64)` — P0
- Creates `Juror`, transfers stake (≥ `min_juror_stake`) to stake vault.
- MVP: `approved = false` until admin approves.

### `withdraw_stake(amount)` — P1
- Only if `active_disputes == 0`.

### `commit_vote(commitment: [u8;32])` — P0
- Juror approved, stake ≥ min, status == Voting, `now < phase_deadline`.
- Juror ≠ proposer and ≠ disputer.
- `commitment = sha256(market_id_le || choice_u8 || salt[32] || juror_pubkey)`.
- Creates `Vote`; `commits += 1`; `juror.active_disputes += 1`.
- First commit after deadline is rejected. When `now >= phase_deadline`,
  the next `reveal_vote` (or a permissionless `advance_phase`) moves
  status → Revealing with `phase_deadline = old + reveal_secs`.

### `reveal_vote(choice: Side, salt: [u8;32])` — P0
- status == Revealing (or Voting past commit deadline → auto-advance), within window.
- Recompute and match commitment. Tally `yes_votes`/`no_votes`, `reveals += 1`.

### `tally()` — P0
- Permissionless, after reveal deadline.
- If `reveals < jury_quorum`: extend one more commit+reveal round (once);
  if still short → proposal stands (proposer wins), disputer bond refunded.
- Majority decides `final_outcome`. **Tie → proposal stands**, disputer bond refunded.
- Bonds: loser's bond → 50% to winner of the dispute, 50% to majority jurors
  (split equally among them on `settle_vote`). Winner's bond refunded.
- status = Finalized.

### `settle_vote()` — P1
- Per juror, after tally. Majority voters: claim reward share. Minority voters
  and non-revealers: slash `slash_bps` of stake to the bond pool / treasury.
  `active_disputes -= 1`.
  (P0 fallback if short on time: no slashing, majority still paid.)

---

## Settlement

### `execute_settlement()` — P0
- Permissionless. status == Finalized.
- CPI `pm_amm::resolve_market(final_outcome)` signed by resolver PDA.
- status = Settled. Emit `MarketSettled { market_id, outcome, path, evidence..., rules_hash }`.
- Client should add `ComputeBudget::set_compute_unit_limit(1_400_000)`.

## Fallbacks

### `escalate_stale()` — P1
- Permissionless.
- Price market, status == Created, `now > end_ts + max_delay_secs` → switch
  to optimistic path (status stays Created, `kind` effective = Optimistic, flag `escalated = true`).
- Any market not Finalized by `end_ts + resolution_timeout_secs` with no
  activity → emits `StaleMarket` so keepers/UI can surface it. (No admin
  override. If nobody proposes, any user can propose with a bond.)

---

## Events (for receipts + indexer)
`MarketCreated, PriceEvidenceSubmitted, OutcomeProposed, Disputed, VoteCommitted,
VoteRevealed, MarketFinalized, MarketSettled, JurorSlashed`.

## Error enum (start with)
`InvalidEndTs, InvalidName, InvalidPriceRules, WrongMarketKind, NotExpired,
WrongStatus, WindowOpen, WindowClosed, UnverifiedPrice, FeedMismatch,
PublishTimeOutOfRange, ConfidenceTooWide, NotEarlier, BondTooSmall,
SelfDispute, JurorNotApproved, StakeTooLow, ConflictedJuror, AlreadyCommitted,
CommitmentMismatch, NothingToClaim, MathOverflow`.
