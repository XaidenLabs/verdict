use anchor_lang::prelude::*;
use pm_amm::cpi::accounts::ResolveMarket;
use pm_amm::program::PmAmm;
use pm_amm::Side;

use crate::constants::RESOLVER_SEED;

/// Settle: only Verdict's own rules decide the outcome; the resolver PDA signs.
///
/// Day 1 scope: the outcome is passed in directly by the caller. Real
/// rule verification (Pyth evidence / finalized dispute) lands with the
/// price and optimistic paths — see docs/04-protocol-spec.md `execute_settlement`.
pub fn settle(ctx: Context<Settle>, market_id: u64, outcome: Side) -> Result<()> {
    let id = market_id.to_le_bytes();
    let seeds: &[&[u8]] = &[RESOLVER_SEED, &id, &[ctx.bumps.resolver]];
    let cpi = CpiContext::new_with_signer(
        ctx.accounts.pm_amm_program.key(),
        ResolveMarket {
            signer: ctx.accounts.resolver.to_account_info(),
            market: ctx.accounts.market.to_account_info(),
        },
        std::slice::from_ref(&seeds),
    );
    pm_amm::cpi::resolve_market(cpi, outcome)
}

#[derive(Accounts)]
#[instruction(market_id: u64)]
pub struct Settle<'info> {
    /// CHECK: PDA signer
    #[account(seeds = [RESOLVER_SEED, market_id.to_le_bytes().as_ref()], bump)]
    pub resolver: UncheckedAccount<'info>,
    /// CHECK: pm-AMM checks market.authority == resolver
    #[account(mut)]
    pub market: UncheckedAccount<'info>,
    pub pm_amm_program: Program<'info, PmAmm>,
}
