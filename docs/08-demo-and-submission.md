# 08 — Demo and submission

## Demo video (2:30–3:00 max)

| Time | Shot | Line |
|---|---|---|
| 0:00 | pm-AMM README "admin-only resolution" highlighted | "Every prediction market has one question it can't answer on its own: who decides who won?" |
| 0:15 | Verdict landing | "Verdict is the resolution layer for prediction markets on Solana. Plugged into PREDICT's pm-AMM." |
| 0:25 | Studio: create SOL > $X market, show rules hash | "Rules are compiled and committed on-chain before anyone trades. The creator can't change them." |
| 0:45 | Explorer: pm-AMM market authority = Verdict PDA | "No human key can resolve this market. Only Verdict's program." |
| 0:55 | Trade YES, expiry, Pyth evidence submitted, an earlier price overrides a cherry-picked one | "Price questions settle from Pyth. Cherry-pick a price and anyone can replace it with the honest one." |
| 1:20 | Settled → claim winnings | Payout on screen |
| 1:30 | Optimistic market: villain proposes a false outcome | "Other questions: anyone proposes with a bond. Here's someone lying." |
| 1:45 | Honest user disputes → jurors commit, reveal | "A dispute goes to staked jurors. One person, one vote. Hidden until reveal." |
| 2:10 | Tally overturns, villain's bond slashed, settles | "The lie costs money. The truth gets paid." |
| 2:20 | Receipt page | "Every market gets a public receipt anyone can verify." |
| 2:35 | SDK 5-line snippet + "integrate with any market" | "Any Solana prediction market can plug in." |
| 2:45 | Logo + links | "Verdict. Trade uncertainty. Settle with certainty." |

Record on devnet with short windows (60–120 s). Cut waiting time; don't fake it.

## README (judges read this first)
1. One-liner + 20-second GIF of the resolution timeline
2. Problem (quote pm-AMM limitation)
3. How it works (five layers diagram)
4. **What we built during the hackathon** (everything; built Dec 1–8; pm-AMM is
   third-party, MIT, used unmodified via CPI)
5. Live devnet links: program IDs, sample settled markets, receipt pages
6. Run it locally (exact commands)
7. Tests: count + how to run
8. Security: devnet only, pm-AMM unaudited, known limitations (no Void outcome,
   allowlisted jurors in MVP)
9. Roadmap + business model

## Submission checklist
- [ ] GitHub public, README complete
- [ ] Live demo URL (Vercel) works without wallet for browsing
- [ ] Video link (YouTube unlisted or Loom)
- [ ] Description states what's new and that pm-AMM is a third-party open-source component
- [ ] Apply to "Best use of the pm-AMM by PREDICTSpark" bounty per its brief
- [ ] Submit by 6 PM WAT Dec 8 (hard deadline 10 PM WAT)
- [ ] Re-open every link from a logged-out browser after submitting
