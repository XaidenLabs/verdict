# 02 — pm-AMM integration (source of truth for anything touching pm-AMM)

Source: https://github.com/Mattdgn/pm-amm, read at commit `3faa955` (May 25 2026).
MIT licensed. Built by @mattdgn for the $PREDICT hackathon on justspark.fun.

## Verdict on feasibility: GO

A program we control **can** be the resolution authority, without changing
pm-AMM. Status: confirmed by reading the code; **not yet executed**. The Day 1
LiteSVM test (below) turns this into a proven fact.

## What the code says

### `resolve_market` (`instructions/resolve_market.rs`)

```rust
#[derive(Accounts)]
pub struct ResolveMarket<'info> {
    pub signer: Signer<'info>,
    #[account(mut, constraint = market.authority == signer.key() @ PmAmmError::Unauthorized)]
    pub market: Box<Account<'info, Market>>,
}
// handler: require!(!market.resolved); require!(now >= market.end_ts);
//          accrual::accrue_first(market, now)?; market.resolved = true; set_winning_side(side)
```

Only checks: signer == `market.authority`, not already resolved, and expired.
A PDA signing through `invoke_signed` satisfies `Signer`.

### `initialize_market` (`instructions/initialize_market.rs`)

- Args: `market_id: u64, end_ts: i64, name: String`.
- `authority: Signer` and `#[account(mut)]`. It is `payer` for: `market`,
  `yes_mint`, `no_mint`, `vault` (all `init`), and it pays for two Metaplex
  metadata accounts via CPI.
- Sets `market.authority = authority.key()`. **No instruction ever changes it.**
- Checks: `end_ts > now + 300`, `name` 1–64 bytes, collateral mint has 6 decimals.
- Accounts (in order): `authority, market, collateral_mint, yes_mint, no_mint,
  vault, yes_metadata, no_metadata, token_metadata_program, system_program,
  token_program, rent`.

**Consequences:**
1. Verdict must create the market itself via CPI, so the resolver PDA becomes
   the authority. We cannot adopt markets someone else created.
2. The resolver PDA pays rent, so it must be a **system-owned account with no
   data, funded beforehand**. A PDA can pay for `create_account` when its
   seeds sign the CPI. Fund it with a `system_program::transfer` from the user
   inside `create_*_market` before the CPI.

### Seeds

| Account | Seeds |
|---|---|
| Market | `[b"market", market_id.to_le_bytes()]` |
| YES mint | `[b"yes_mint", market]` |
| NO mint | `[b"no_mint", market]` |
| Vault (USDC) | `[b"vault", market]` |
| LP position | `[b"lp", market, owner]` (confirm in `state.rs`) |
| Metaplex metadata | `[b"metadata", mpl_program_id, mint]` under the Metaplex program |

### Other instructions we use (unchanged, called by users directly)

`deposit_liquidity(amount)`, `swap(direction, amount_in, min_output)` with
`SwapDirection::{UsdcToYes, UsdcToNo, YesToUsdc, NoToUsdc, YesToNo, NoToYes}`,
`withdraw_liquidity(shares)`, `accrue()`, `claim_lp_residuals()`,
`redeem_pair(amount)`, `claim_winnings(amount)`.

### Limits and gaps we must design around

| Gap | Impact | Our handling |
|---|---|---|
| `Side` = `Yes`/`No` only | No "invalid/void" outcome | MVP: jury votes Yes/No only; rule compiler forces unambiguous questions. Upstream PR for a Void outcome is a stretch goal |
| No resolution deadline | Market can sit unresolved forever | Verdict adds `escalate_stale` after `resolution_timeout` |
| Global `market_id` namespace | Front-running a chosen id makes our create fail | Ids from our counter, offset into a high range; client retries |
| Heavy math (1.4M CU budgets in their tests) | Pyth verification + resolve CPI in one ix may exceed limits | Two-step: our `finalize_*` then a separate `execute_settlement` CPI |
| Resolve → claim never tested in their TS suite | Unknown bugs in the payout path | We test it in LiteSVM; offer the test upstream as a PR |
| Unaudited | Real-money risk | Devnet only, stated in README |
| Devnet deployment not verified by us | Deployed binary might differ from source | Test against canonical devnet ID; keep our own deployment of the same commit as a fallback |

## Integration path

```
User ──create_price_market / create_optimistic_market──▶ Verdict
          1. init VerdictMarket (rules, rules_hash, config)
          2. transfer SOL → resolver PDA (rent budget)
          3. CPI pm_amm::initialize_market  (authority = resolver PDA, signed by seeds)

Traders / LPs ──deposit / swap / redeem──▶ pm-AMM directly   (Verdict not involved)

After end_ts:
  price path:      submit_price_evidence → (challenge window) → finalize_price
  optimistic path: propose_outcome → (window) → finalize_undisputed
                   or dispute → commit_vote → reveal_vote → tally
  both:            execute_settlement  ── CPI pm_amm::resolve_market(outcome), PDA signs
Holders ──claim_winnings──▶ pm-AMM directly
```

## CPI code shape (Anchor 1.0)

```rust
let id = market_id.to_le_bytes();
let seeds: &[&[u8]] = &[RESOLVER_SEED, &id, &[vmarket.resolver_bump]];
let cpi = CpiContext::new_with_signer(
    ctx.accounts.pm_amm_program.to_account_info(), // or .key() — check Anchor 1.0 signature
    pm_amm::cpi::accounts::ResolveMarket {
        signer: ctx.accounts.resolver.to_account_info(),
        market: ctx.accounts.pm_market.to_account_info(),
    },
    &[seeds],
);
pm_amm::cpi::resolve_market(cpi, outcome)?;
```

If the crate dependency causes version conflicts, use:

```rust
declare_program!(pm_amm); // reads idls/pm_amm.json
use pm_amm::{cpi, cpi::accounts::ResolveMarket, program::PmAmm, types::Side};
```

## Day 1 proof test (the gate for the whole project)

LiteSVM, Rust, in `tests/day1_integration.rs`:

1. Load `fixtures/pm_amm.so` at the pm-AMM program ID, `fixtures/mpl_token_metadata.so`
   at `metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s`, and `verdict.so`.
2. Create a 6-decimal mock USDC mint; fund user and LP.
3. Verdict `create_market(id, end_ts = now + 3600, "SOL > $200 Dec 8")`.
   Assert `pm_market.authority == resolver_pda`.
4. LP `deposit_liquidity(100 USDC)`; user `swap(UsdcToYes, 10 USDC, 0)`.
5. Negative: Verdict `settle` before `end_ts` → `MarketNotExpired`.
   Negative: anyone else calling pm-AMM `resolve_market` → `Unauthorized`.
6. Warp the Clock sysvar past `end_ts`.
7. Verdict `settle(Yes)`. Assert `resolved == true`, `winning_side == 1`.
8. User `claim_winnings(all)`. Assert USDC balance increased by YES amount.
9. Log CU used by `create_market` and `settle`. Record in `docs/03-architecture.md`.

Passing this = GO confirmed. Failing = paste the error into the session and fix.
