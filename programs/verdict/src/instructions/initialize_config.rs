use anchor_lang::prelude::*;
use anchor_spl::associated_token::AssociatedToken;
use anchor_spl::token::{Mint, Token, TokenAccount};

use crate::constants::{BONDS_SEED, CONFIG_SEED, STAKES_SEED};
use crate::errors::VerdictError;
use crate::state::Config;

#[derive(AnchorSerialize, AnchorDeserialize, Clone)]
pub struct InitializeConfigParams {
    pub min_proposal_bond: u64,
    pub challenge_window_secs: i64,
    pub price_challenge_secs: i64,
    pub commit_secs: i64,
    pub reveal_secs: i64,
    pub min_juror_stake: u64,
    pub jury_quorum: u8,
    pub slash_bps: u16,
    pub resolution_timeout_secs: i64,
    pub id_offset: u64,
    pub allowlist_jurors: bool,
}

/// Creates `Config` plus its bond and stake vaults (docs/04 Admin section).
/// The signer becomes `admin`; no instruction ever lets `admin` resolve a
/// market directly (docs/03 Security model).
pub fn initialize_config(ctx: Context<InitializeConfig>, params: InitializeConfigParams) -> Result<()> {
    require!(params.jury_quorum > 0, VerdictError::InvalidConfigParams);
    require!(
        params.slash_bps as u32 <= 10_000,
        VerdictError::InvalidConfigParams
    );
    require!(
        params.challenge_window_secs > 0
            && params.price_challenge_secs > 0
            && params.commit_secs > 0
            && params.reveal_secs > 0
            && params.resolution_timeout_secs > 0,
        VerdictError::InvalidConfigParams
    );

    let config = &mut ctx.accounts.config;
    config.admin = ctx.accounts.admin.key();
    config.bond_mint = ctx.accounts.bond_mint.key();
    config.min_proposal_bond = params.min_proposal_bond;
    config.challenge_window_secs = params.challenge_window_secs;
    config.price_challenge_secs = params.price_challenge_secs;
    config.commit_secs = params.commit_secs;
    config.reveal_secs = params.reveal_secs;
    config.min_juror_stake = params.min_juror_stake;
    config.jury_quorum = params.jury_quorum;
    config.slash_bps = params.slash_bps;
    config.resolution_timeout_secs = params.resolution_timeout_secs;
    config.market_counter = 0;
    config.id_offset = params.id_offset;
    config.allowlist_jurors = params.allowlist_jurors;
    config.bump = ctx.bumps.config;

    Ok(())
}

#[derive(Accounts)]
pub struct InitializeConfig<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,

    #[account(
        init,
        payer = admin,
        space = 8 + Config::INIT_SPACE,
        seeds = [CONFIG_SEED],
        bump,
    )]
    pub config: Account<'info, Config>,

    /// USDC (or mock) mint, 6 decimals, used for both bonds and juror stakes.
    pub bond_mint: Box<Account<'info, Mint>>,

    /// CHECK: PDA with no data, only used as the bond vault's token authority.
    #[account(seeds = [BONDS_SEED], bump)]
    pub bonds_authority: UncheckedAccount<'info>,

    #[account(
        init,
        payer = admin,
        associated_token::mint = bond_mint,
        associated_token::authority = bonds_authority,
    )]
    pub bond_vault: Box<Account<'info, TokenAccount>>,

    /// CHECK: PDA with no data, only used as the stake vault's token authority.
    #[account(seeds = [STAKES_SEED], bump)]
    pub stakes_authority: UncheckedAccount<'info>,

    #[account(
        init,
        payer = admin,
        associated_token::mint = bond_mint,
        associated_token::authority = stakes_authority,
    )]
    pub stake_vault: Box<Account<'info, TokenAccount>>,

    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}
