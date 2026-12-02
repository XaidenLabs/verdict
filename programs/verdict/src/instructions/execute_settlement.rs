use anchor_lang::prelude::*;
use pm_amm::cpi::accounts::ResolveMarket;
use pm_amm::program::PmAmm;

use crate::constants::{RESOLVER_SEED, VMARKET_SEED};
use crate::errors::VerdictError;
use crate::events::MarketSettled;
use crate::state::{MarketStatus, Outcome, VerdictMarket};

fn to_pm_amm_side(outcome: Outcome) -> pm_amm::Side {
    match outcome {
        Outcome::Yes => pm_amm::Side::Yes,
        Outcome::No => pm_amm::Side::No,
    }
}

/// docs/04-protocol-spec.md `execute_settlement`. Permissionless - anyone can
/// push a Finalized market across the finish line once the price or
/// optimistic/jury path has already decided `final_outcome`.
pub fn execute_settlement(ctx: Context<ExecuteSettlement>) -> Result<()> {
    let vmarket = &mut ctx.accounts.vmarket;
    require!(vmarket.status == MarketStatus::Finalized, VerdictError::WrongStatus);

    let id = vmarket.market_id.to_le_bytes();
    let seeds: &[&[u8]] = &[RESOLVER_SEED, &id, &[vmarket.resolver_bump]];
    let cpi = CpiContext::new_with_signer(
        ctx.accounts.pm_amm_program.key(),
        ResolveMarket {
            signer: ctx.accounts.resolver.to_account_info(),
            market: ctx.accounts.market.to_account_info(),
        },
        std::slice::from_ref(&seeds),
    );
    pm_amm::cpi::resolve_market(cpi, to_pm_amm_side(vmarket.final_outcome))?;

    let now = Clock::get()?.unix_timestamp;
    vmarket.status = MarketStatus::Settled;
    vmarket.settled_at = now;

    emit!(MarketSettled {
        market_id: vmarket.market_id,
        outcome: vmarket.final_outcome,
        rules_hash: vmarket.rules_hash,
    });
    Ok(())
}

#[derive(Accounts)]
pub struct ExecuteSettlement<'info> {
    #[account(
        mut,
        seeds = [VMARKET_SEED, vmarket.market_id.to_le_bytes().as_ref()],
        bump = vmarket.bump,
    )]
    pub vmarket: Account<'info, VerdictMarket>,

    /// CHECK: PDA signer, matches vmarket.resolver_bump
    #[account(
        seeds = [RESOLVER_SEED, vmarket.market_id.to_le_bytes().as_ref()],
        bump = vmarket.resolver_bump,
    )]
    pub resolver: UncheckedAccount<'info>,

    /// CHECK: pm-AMM checks market.authority == resolver; we additionally
    /// require it match the market this vmarket was created for.
    #[account(mut, address = vmarket.pm_market)]
    pub market: UncheckedAccount<'info>,

    pub pm_amm_program: Program<'info, PmAmm>,
}
