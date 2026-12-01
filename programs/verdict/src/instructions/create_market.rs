use anchor_lang::prelude::*;
use anchor_lang::system_program::{self, Transfer};
use pm_amm::cpi::accounts::InitializeMarket;
use pm_amm::program::PmAmm;

use crate::constants::RESOLVER_SEED;

/// Create a pm-AMM market whose `authority` is Verdict's resolver PDA.
///
/// The resolver PDA is system-owned with zero data, so it is never
/// `init`-ed by Anchor. It only becomes a valid rent payer once it holds
/// enough lamports, which is why `resolver_rent_lamports` is funded from
/// `payer` in this same instruction, before the CPI.
///
/// Day 1 scope: takes a raw `market_id` directly. Once `Config` and
/// `VerdictMarket` land (build plan P0 #2), market ids come from
/// `config.id_offset + config.market_counter` and this gets a rules_hash -
/// see docs/04-protocol-spec.md `create_price_market` / `create_optimistic_market`.
pub fn create_market(
    ctx: Context<CreateMarket>,
    market_id: u64,
    end_ts: i64,
    name: String,
    resolver_rent_lamports: u64,
) -> Result<()> {
    let a = &ctx.accounts;

    system_program::transfer(
        CpiContext::new(
            a.system_program.key(),
            Transfer {
                from: a.payer.to_account_info(),
                to: a.resolver.to_account_info(),
            },
        ),
        resolver_rent_lamports,
    )?;

    let id = market_id.to_le_bytes();
    let seeds: &[&[u8]] = &[RESOLVER_SEED, &id, &[ctx.bumps.resolver]];
    let cpi = CpiContext::new_with_signer(
        a.pm_amm_program.key(),
        InitializeMarket {
            authority: a.resolver.to_account_info(),
            market: a.market.to_account_info(),
            collateral_mint: a.collateral_mint.to_account_info(),
            yes_mint: a.yes_mint.to_account_info(),
            no_mint: a.no_mint.to_account_info(),
            vault: a.vault.to_account_info(),
            yes_metadata: a.yes_metadata.to_account_info(),
            no_metadata: a.no_metadata.to_account_info(),
            token_metadata_program: a.token_metadata_program.to_account_info(),
            system_program: a.system_program.to_account_info(),
            token_program: a.token_program.to_account_info(),
            rent: a.rent.to_account_info(),
        },
        std::slice::from_ref(&seeds),
    );
    pm_amm::cpi::initialize_market(cpi, market_id, end_ts, name)
}

#[derive(Accounts)]
#[instruction(market_id: u64)]
pub struct CreateMarket<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    /// CHECK: system-owned PDA, funded above; becomes pm-AMM market authority + payer
    #[account(mut, seeds = [RESOLVER_SEED, market_id.to_le_bytes().as_ref()], bump)]
    pub resolver: UncheckedAccount<'info>,
    /// CHECK: validated by pm-AMM
    #[account(mut)]
    pub market: UncheckedAccount<'info>,
    /// CHECK: validated by pm-AMM
    pub collateral_mint: UncheckedAccount<'info>,
    /// CHECK: validated by pm-AMM
    #[account(mut)]
    pub yes_mint: UncheckedAccount<'info>,
    /// CHECK: validated by pm-AMM
    #[account(mut)]
    pub no_mint: UncheckedAccount<'info>,
    /// CHECK: validated by pm-AMM
    #[account(mut)]
    pub vault: UncheckedAccount<'info>,
    /// CHECK: validated by pm-AMM
    #[account(mut)]
    pub yes_metadata: UncheckedAccount<'info>,
    /// CHECK: validated by pm-AMM
    #[account(mut)]
    pub no_metadata: UncheckedAccount<'info>,
    /// CHECK: validated by pm-AMM
    pub token_metadata_program: UncheckedAccount<'info>,
    pub pm_amm_program: Program<'info, PmAmm>,
    pub system_program: Program<'info, System>,
    /// CHECK: validated by pm-AMM
    pub token_program: UncheckedAccount<'info>,
    pub rent: Sysvar<'info, Rent>,
}
