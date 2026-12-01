# Start here (Alfred)

1. Put this folder where you want the repo, e.g. `~/code/verdict`, and run
   `git init`.
2. Clone pm-AMM next to it: `git clone https://github.com/Mattdgn/pm-amm ../pm-amm`.
3. Open the folder in Claude Code and run `/day1`.
   It reads `CLAUDE.md`, builds pm-AMM, fixes the proof-of-concept, and runs the
   integration test.
4. When Day 1 is green, run `/next` for each instruction, in order.
5. At the end of each day, check the Status section in `CLAUDE.md`.

Everything Claude Code needs is in `CLAUDE.md` and `docs/`. If you change a
design decision, record it in `docs/09-decisions-and-risks.md` so later
sessions follow it.
