# 01: Overview - what Verdict is and why it wins

## One-liner

**Verdict is the resolution layer for prediction markets on Solana.** Markets
created through Verdict can only be settled by rules committed on-chain before
trading starts: Pyth for price questions, bonded proposals for everything else,
and a staked human jury when someone disputes.

## The problem

Prediction markets are only as trustworthy as whoever decides the outcome.

- **Centralized admin:** most Solana prediction markets today, including
  PREDICT's pm-AMM, resolve with one admin key. Traders must trust that person.
  pm-AMM's README lists this as a known limitation: *"admin-only resolution
  (no oracle integration)"*, and its roadmap lists oracle integration as unbuilt.
- **Token-weighted voting:** whoever holds the most governance tokens can swing
  disputed outcomes. This is the publicly criticized weakness of UMA-style
  resolution on large prediction markets.
- **Ambiguous rules:** "Will SOL hit $200?" leaves out which feed, which
  timestamp, whether a one-second wick counts, and what happens if the oracle is
  down. Ambiguity is where disputes and manipulation come from.
- **Changeable rules:** when a creator controls resolution, nothing stops them
  re-interpreting the question after people have traded.

## The solution: five layers

| Layer | What it does | Where it lives |
|---|---|---|
| 1. Compile + commit | Turns a question into structured rules (feed, comparator, threshold, timestamp, fallbacks) and stores a hash of them on-chain at creation | Frontend (Market Studio) + `create_*_market` |
| 2. Auto-settle | Price questions settle from a verified Pyth update. Anyone can replace a submitted price with an *earlier* valid one during a short window, so cherry-picking doesn't work | `submit_price_evidence`, `finalize_price` |
| 3. Optimistic | Non-price questions: anyone proposes an outcome with a bond. Unchallenged after the window → final | `propose_outcome`, `finalize_undisputed` |
| 4. Human jury | A challenge (matching bond) sends it to staked jurors. One juror, one vote, commit-reveal, slashing for no-shows and minority votes | `dispute`, `commit_vote`, `reveal_vote`, `tally` |
| 5. Receipt | Every settlement stores its evidence; a public page recomputes the rules hash and links every transaction | `execute_settlement` + `/receipt/[id]` |

Settlement into pm-AMM is a CPI signed by Verdict's resolver PDA, which is the
market's on-chain authority. **No human key can resolve a Verdict market.**

## Who uses it

1. **Prediction-market builders** (first customer: anyone running pm-AMM).
   They get credible resolution without building an oracle and court system.
2. **Traders** who want to know, before buying, exactly how a market settles,
   and that the creator can't change it.
3. **Jurors** who earn fees for honest votes on disputes.

## Why Solana

- Commit-reveal voting means 2 transactions per juror per dispute. That's
  affordable on Solana, and prohibitive on Ethereum mainnet.
- Pyth's pull oracle posts verified price updates to Solana accounts that our
  program can check on-chain.
- Composability: Verdict creates and resolves pm-AMM markets through CPI.
  Any Solana market program with an authority-based resolve can plug in the same way.

## Positioning against what exists

- **Other Solana markets with oracle settlement** (e.g. Sortis `sol-pm` and
  others found in research): they settle *their own* markets. Verdict is
  **infrastructure for someone else's AMM**, adds a dispute layer for non-price
  questions, and produces verifiable receipts.
- **Off-chain resolution tools** (rule analysis dashboards): Verdict enforces
  rules in a program, not in a report.
- **UMA-style optimistic oracles:** same optimistic first step, but disputes go
  to staked humans with one vote each, not to a token-weighted vote.

## How we map to the judging criteria

The judges ask one question: *could this be a real product that people will
actually use?* They look for four things:

| Criterion | Our evidence |
|---|---|
| Real user and problem | pm-AMM's own README names the gap; documented controversies around resolution |
| Working end-to-end demo | Devnet: create → trade → resolve via Pyth; create → propose → dispute → jury → settle; payouts claimed |
| Reason it belongs on Solana | CPI composability, cheap commit-reveal, Pyth pull oracle |
| Quality of execution | LiteSVM tests for every instruction, clean SDK, polished UI, honest README |

Extra signals that separate us from the pack:
- A PR to pm-AMM's repo adding the resolution tests they never had.
- An SDK with a "resolve your market in 5 lines" example.
- A demo with a clear villain (a false proposal) defeated on-chain.

## Business model (post-hackathon)

- Settlement fee (e.g. 0.1–0.5% of market volume or a flat fee per market),
  paid by the market creator/integrator.
- Dispute bonds fund juror rewards; the protocol takes a small cut.
- Later: categorical markets, more oracle adapters (Switchboard, sports data),
  World ID or other proof-of-personhood for jurors.

## Odds, honestly

We estimated roughly 500–600 real submissions, of which maybe 30–60 are serious.
A fully working, differentiated, polished infra project should be in that group.
From there, a top-six finish is a gut estimate of 15–30%. Not guaranteed. What
moves it: the demo, a real integration with pm-AMM, and verifiable on-chain
evidence. Not feature count.
