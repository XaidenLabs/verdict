use anchor_lang::prelude::*;
use anchor_spl::token::{self, Token, TokenAccount, Transfer};

use crate::constants::{BONDS_SEED, CONFIG_SEED, VMARKET_SEED};
use crate::errors::VerdictError;
use crate::events::{Disputed, MarketFinalized, OutcomeProposed};
use crate::state::{Config, MarketStatus, Outcome, VerdictMarket};

/// docs/04-protocol-spec.md `propose_outcome`.
pub fn propose_outcome(ctx: Context<ProposeOutcome>, outcome: Outcome) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let vmarket = &mut ctx.accounts.vmarket;

    require!(
        vmarket.kind == crate::state::MarketKind::Optimistic || vmarket.escalated,
        VerdictError::WrongMarketKind
    );
    require!(now >= vmarket.end_ts, VerdictError::NotExpired);
    require!(vmarket.status == MarketStatus::Created, VerdictError::WrongStatus);

    let bond = vmarket.min_proposal_bond;
    token::transfer(
        CpiContext::new(
            ctx.accounts.token_program.key(),
            Transfer {
                from: ctx.accounts.proposer_bond_account.to_account_info(),
                to: ctx.accounts.bond_vault.to_account_info(),
                authority: ctx.accounts.proposer.to_account_info(),
            },
        ),
        bond,
    )?;

    vmarket.proposer = ctx.accounts.proposer.key();
    vmarket.proposed_outcome = outcome;
    vmarket.proposal_bond = bond;
    vmarket.status = MarketStatus::Proposed;
    vmarket.phase_deadline = now + vmarket.challenge_window_secs;

    emit!(OutcomeProposed {
        market_id: vmarket.market_id,
        proposer: vmarket.proposer,
        outcome,
        bond,
    });
    Ok(())
}

/// docs/04-protocol-spec.md `dispute`.
pub fn dispute(ctx: Context<Dispute>) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let vmarket = &mut ctx.accounts.vmarket;

    require!(vmarket.status == MarketStatus::Proposed, VerdictError::WrongStatus);
    require!(now < vmarket.phase_deadline, VerdictError::WindowClosed);
    require!(
        ctx.accounts.disputer.key() != vmarket.proposer,
        VerdictError::SelfDispute
    );

    let bond = vmarket.proposal_bond;
    token::transfer(
        CpiContext::new(
            ctx.accounts.token_program.key(),
            Transfer {
                from: ctx.accounts.disputer_bond_account.to_account_info(),
                to: ctx.accounts.bond_vault.to_account_info(),
                authority: ctx.accounts.disputer.to_account_info(),
            },
        ),
        bond,
    )?;

    vmarket.disputer = ctx.accounts.disputer.key();
    vmarket.dispute_bond = bond;
    vmarket.status = MarketStatus::Voting;
    vmarket.phase_deadline = now + vmarket.commit_secs;

    emit!(Disputed {
        market_id: vmarket.market_id,
        disputer: vmarket.disputer,
        bond,
    });
    Ok(())
}

/// docs/04-protocol-spec.md `finalize_undisputed`. Permissionless.
pub fn finalize_undisputed(ctx: Context<FinalizeUndisputed>) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let vmarket = &mut ctx.accounts.vmarket;

    require!(vmarket.status == MarketStatus::Proposed, VerdictError::WrongStatus);
    require!(now >= vmarket.phase_deadline, VerdictError::WindowOpen);

    let bonds_bump = ctx.bumps.bonds_authority;
    let seeds: &[&[u8]] = &[BONDS_SEED, &[bonds_bump]];
    token::transfer(
        CpiContext::new_with_signer(
            ctx.accounts.token_program.key(),
            Transfer {
                from: ctx.accounts.bond_vault.to_account_info(),
                to: ctx.accounts.proposer_bond_account.to_account_info(),
                authority: ctx.accounts.bonds_authority.to_account_info(),
            },
            std::slice::from_ref(&seeds),
        ),
        vmarket.proposal_bond,
    )?;

    let outcome = vmarket.proposed_outcome;
    vmarket.final_outcome = outcome;
    vmarket.status = MarketStatus::Finalized;
    vmarket.finalized_at = now;

    emit!(MarketFinalized {
        market_id: vmarket.market_id,
        outcome,
    });
    Ok(())
}

#[derive(Accounts)]
pub struct ProposeOutcome<'info> {
    #[account(mut)]
    pub proposer: Signer<'info>,

    #[account(seeds = [CONFIG_SEED], bump = config.bump)]
    pub config: Account<'info, Config>,

    #[account(
        mut,
        seeds = [VMARKET_SEED, vmarket.market_id.to_le_bytes().as_ref()],
        bump = vmarket.bump,
    )]
    pub vmarket: Account<'info, VerdictMarket>,

    #[account(
        mut,
        associated_token::mint = config.bond_mint,
        associated_token::authority = proposer,
    )]
    pub proposer_bond_account: Box<Account<'info, TokenAccount>>,

    /// CHECK: PDA with no data, only used as the bond vault's token authority.
    #[account(seeds = [BONDS_SEED], bump)]
    pub bonds_authority: UncheckedAccount<'info>,

    #[account(
        mut,
        associated_token::mint = config.bond_mint,
        associated_token::authority = bonds_authority,
    )]
    pub bond_vault: Box<Account<'info, TokenAccount>>,

    pub token_program: Program<'info, Token>,
}

#[derive(Accounts)]
pub struct Dispute<'info> {
    #[account(mut)]
    pub disputer: Signer<'info>,

    #[account(seeds = [CONFIG_SEED], bump = config.bump)]
    pub config: Account<'info, Config>,

    #[account(
        mut,
        seeds = [VMARKET_SEED, vmarket.market_id.to_le_bytes().as_ref()],
        bump = vmarket.bump,
    )]
    pub vmarket: Account<'info, VerdictMarket>,

    #[account(
        mut,
        associated_token::mint = config.bond_mint,
        associated_token::authority = disputer,
    )]
    pub disputer_bond_account: Box<Account<'info, TokenAccount>>,

    /// CHECK: PDA with no data, only used as the bond vault's token authority.
    #[account(seeds = [BONDS_SEED], bump)]
    pub bonds_authority: UncheckedAccount<'info>,

    #[account(
        mut,
        associated_token::mint = config.bond_mint,
        associated_token::authority = bonds_authority,
    )]
    pub bond_vault: Box<Account<'info, TokenAccount>>,

    pub token_program: Program<'info, Token>,
}

#[derive(Accounts)]
pub struct FinalizeUndisputed<'info> {
    #[account(seeds = [CONFIG_SEED], bump = config.bump)]
    pub config: Account<'info, Config>,

    #[account(
        mut,
        seeds = [VMARKET_SEED, vmarket.market_id.to_le_bytes().as_ref()],
        bump = vmarket.bump,
    )]
    pub vmarket: Account<'info, VerdictMarket>,

    /// CHECK: PDA with no data, only used as the bond vault's token authority.
    #[account(seeds = [BONDS_SEED], bump)]
    pub bonds_authority: UncheckedAccount<'info>,

    #[account(
        mut,
        associated_token::mint = config.bond_mint,
        associated_token::authority = bonds_authority,
    )]
    pub bond_vault: Box<Account<'info, TokenAccount>>,

    #[account(
        mut,
        associated_token::mint = config.bond_mint,
        associated_token::authority = vmarket.proposer,
    )]
    pub proposer_bond_account: Box<Account<'info, TokenAccount>>,

    pub token_program: Program<'info, Token>,
}
