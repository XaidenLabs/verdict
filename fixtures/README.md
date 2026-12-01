# Fixtures

LiteSVM test fixtures. See `docs/06-testing.md` for the full list and the
required-tests checklist.

| File | How it was produced |
|---|---|
| `mpl_token_metadata.so` | `solana program dump -u m metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s fixtures/mpl_token_metadata.so` (2026-12-01) |
| `pm_amm.so` | `cargo build-sbf` in `../pm-amm/anchor/programs/pm_amm`, pinned at pm-AMM commit `3faa955` |
| `pyth_receiver.so` | not yet produced — needed for the price path (Day 2) |
| `price_update_sol.json` | not yet produced — needed for the price path (Day 2) |

Don't hand-edit these. Re-run the command above if pm-AMM's pinned commit
changes.
