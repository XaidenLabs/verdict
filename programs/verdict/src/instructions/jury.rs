use anchor_lang::prelude::*;
use anchor_spl::token::{self, Token, TokenAccount, Transfer};
use sha2::{Digest, Sha256};

use crate::constants::{BONDS_SEED, CONFIG_SEED, JUROR_SEED, STAKES_SEED, VMARKET_SEED, VOTE_SEED};
use crate::errors::VerdictError;
use crate::events::{MarketFinalized, VoteCommitted, VoteRevealed};
use crate::state::{Config, Juror, MarketStatus, Outcome, VerdictMarket, Vote};

/// docs/04 `commitment = sha256(market_id_le || choice_u8 || salt[32] || juror_pubkey)`.
fn compute_commitment(market_id: u64, choice: Outcome, salt: &[u8; 32], juror: &Pubkey) -> [u8; 32] {
    let mut hasher = Sha256::new();
    hasher.update(market_id.to_le_bytes());
    hasher.update([choice as u8]);
    hasher.update(salt);
    hasher.update(juror.as_ref());
    hasher.finalize().into()
}

/// docs/04-protocol-spec.md `register_juror`. MVP: approved starts false
/// until an admin calls `set_juror_approval`.
pub fn register_juror(ctx: Context<RegisterJuror>, stake: u64) -> Result<()> {
    require!(stake >= ctx.accounts.config.min_juror_stake, VerdictError::StakeTooLow);

    token::transfer(
        CpiContext::new(
            ctx.accounts.token_program.key(),
            Transfer {
                from: ctx.accounts.authority_bond_account.to_account_info(),
                to: ctx.accounts.stake_vault.to_account_info(),
                authority: ctx.accounts.authority.to_account_info(),
            },
        ),
        stake,
    )?;

    let juror = &mut ctx.accounts.juror;
    juror.authority = ctx.accounts.authority.key();
    juror.stake = stake;
    juror.active_disputes = 0;
    juror.approved = false;
    juror.votes_cast = 0;
    juror.slashed_total = 0;
    juror.bump = ctx.bumps.juror;
    Ok(())
}

/// docs/04-protocol-spec.md `set_juror_approval`. Signer must be `config.admin`.
pub fn set_juror_approval(ctx: Context<SetJurorApproval>, approved: bool) -> Result<()> {
    require!(
        ctx.accounts.admin.key() == ctx.accounts.config.admin,
        VerdictError::Unauthorized
    );
    ctx.accounts.juror.approved = approved;
    Ok(())
}

/// docs/04-protocol-spec.md `commit_vote`.
pub fn commit_vote(ctx: Context<CommitVote>, commitment: [u8; 32]) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let vmarket = &mut ctx.accounts.vmarket;
    let juror = &mut ctx.accounts.juror;

    require!(juror.approved, VerdictError::JurorNotApproved);
    require!(
        juror.stake >= ctx.accounts.config.min_juror_stake,
        VerdictError::StakeTooLow
    );
    require!(vmarket.status == MarketStatus::Voting, VerdictError::WrongStatus);
    require!(now < vmarket.phase_deadline, VerdictError::WindowClosed);
    require!(
        juror.authority != vmarket.proposer && juror.authority != vmarket.disputer,
        VerdictError::ConflictedJuror
    );

    let vote = &mut ctx.accounts.vote;
    vote.commitment = commitment;
    vote.revealed = false;
    vote.choice = None;
    vote.settled = false;

    vmarket.commits += 1;
    juror.active_disputes += 1;

    emit!(VoteCommitted {
        market_id: vmarket.market_id,
        juror: juror.authority,
    });
    Ok(())
}

/// docs/04-protocol-spec.md `reveal_vote`. Auto-advances Voting -> Revealing
/// on the first call after the commit deadline, same as the spec describes
/// for a permissionless `advance_phase` (there's no separate instruction for
/// it - the next reveal just carries the transition).
pub fn reveal_vote(ctx: Context<RevealVote>, choice: Outcome, salt: [u8; 32]) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let vmarket = &mut ctx.accounts.vmarket;

    if vmarket.status == MarketStatus::Voting && now >= vmarket.phase_deadline {
        vmarket.status = MarketStatus::Revealing;
        vmarket.phase_deadline += vmarket.reveal_secs;
    }
    require!(vmarket.status == MarketStatus::Revealing, VerdictError::WrongStatus);
    require!(now < vmarket.phase_deadline, VerdictError::WindowClosed);

    let vote = &mut ctx.accounts.vote;
    require!(!vote.revealed, VerdictError::AlreadyRevealed);

    let expected = compute_commitment(vmarket.market_id, choice, &salt, &ctx.accounts.juror_authority.key());
    require!(expected == vote.commitment, VerdictError::CommitmentMismatch);

    vote.revealed = true;
    vote.choice = Some(choice);
    match choice {
        Outcome::Yes => vmarket.yes_votes += 1,
        Outcome::No => vmarket.no_votes += 1,
    }
    vmarket.reveals += 1;

    emit!(VoteRevealed {
        market_id: vmarket.market_id,
        juror: ctx.accounts.juror_authority.key(),
        choice,
    });
    Ok(())
}

/// docs/04-protocol-spec.md `tally`. Permissionless.
///
/// Simplified per the build plan's cut order (docs/05 "4. Extra quorum
/// round"): a single commit+reveal round, no extension. Below quorum or a
/// tie both resolve as "proposal stands," refunding both bonds in full with
/// no reward split - there's no dispute winner to reward in either case.
pub fn tally(ctx: Context<Tally>) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let vmarket = &mut ctx.accounts.vmarket;

    require!(
        vmarket.status == MarketStatus::Voting || vmarket.status == MarketStatus::Revealing,
        VerdictError::WrongStatus
    );
    require!(now >= vmarket.phase_deadline, VerdictError::WindowOpen);

    let quorum_met = vmarket.reveals >= ctx.accounts.config.jury_quorum as u16;
    let tied = vmarket.yes_votes == vmarket.no_votes;

    let bonds_bump = ctx.bumps.bonds_authority;
    let seeds: &[&[u8]] = &[BONDS_SEED, &[bonds_bump]];
    let token_program = ctx.accounts.token_program.key();
    let bond_vault = ctx.accounts.bond_vault.to_account_info();
    let bonds_authority = ctx.accounts.bonds_authority.to_account_info();

    let mut final_outcome = vmarket.proposed_outcome;
    let mut reward_per_juror = 0u64;

    if !quorum_met || tied {
        // No decision: proposal stands, both bonds refunded in full.
        if vmarket.proposal_bond > 0 {
            token::transfer(
                CpiContext::new_with_signer(
                    token_program.clone(),
                    Transfer {
                        from: bond_vault.clone(),
                        to: ctx.accounts.proposer_bond_account.to_account_info(),
                        authority: bonds_authority.clone(),
                    },
                    std::slice::from_ref(&seeds),
                ),
                vmarket.proposal_bond,
            )?;
        }
        if vmarket.dispute_bond > 0 {
            token::transfer(
                CpiContext::new_with_signer(
                    token_program.clone(),
                    Transfer {
                        from: bond_vault.clone(),
                        to: ctx.accounts.disputer_bond_account.to_account_info(),
                        authority: bonds_authority.clone(),
                    },
                    std::slice::from_ref(&seeds),
                ),
                vmarket.dispute_bond,
            )?;
        }
    } else {
        let majority_is_yes = vmarket.yes_votes > vmarket.no_votes;
        let outcome = if majority_is_yes { Outcome::Yes } else { Outcome::No };
        let proposer_won = outcome == vmarket.proposed_outcome;

        let (winner_bond, winner_is_proposer, loser_bond) = if proposer_won {
            (vmarket.proposal_bond, true, vmarket.dispute_bond)
        } else {
            (vmarket.dispute_bond, false, vmarket.proposal_bond)
        };
        let winner_account = if winner_is_proposer {
            ctx.accounts.proposer_bond_account.to_account_info()
        } else {
            ctx.accounts.disputer_bond_account.to_account_info()
        };

        let half = loser_bond / 2;
        let winner_payout = winner_bond.checked_add(half).ok_or(VerdictError::MathOverflow)?;
        if winner_payout > 0 {
            token::transfer(
                CpiContext::new_with_signer(
                    token_program,
                    Transfer {
                        from: bond_vault,
                        to: winner_account,
                        authority: bonds_authority,
                    },
                    std::slice::from_ref(&seeds),
                ),
                winner_payout,
            )?;
        }

        let majority_count = if majority_is_yes { vmarket.yes_votes } else { vmarket.no_votes };
        let remaining = loser_bond - half;
        reward_per_juror = if majority_count > 0 {
            remaining / majority_count as u64
        } else {
            0
        };
        final_outcome = outcome;
    }

    vmarket.final_outcome = final_outcome;
    vmarket.reward_per_juror = reward_per_juror;
    vmarket.status = MarketStatus::Finalized;
    vmarket.finalized_at = now;

    emit!(MarketFinalized {
        market_id: vmarket.market_id,
        outcome: vmarket.final_outcome,
    });
    Ok(())
}

/// docs/04-protocol-spec.md `settle_vote`. P1 fallback per the build plan
/// (docs/05): majority jurors are paid their share, no slashing of the
/// minority. `active_disputes` still decrements either way so a juror's
/// stake can eventually be withdrawn.
pub fn settle_vote(ctx: Context<SettleVote>) -> Result<()> {
    let vmarket = &ctx.accounts.vmarket;
    require!(vmarket.status == MarketStatus::Finalized, VerdictError::WrongStatus);

    let vote = &mut ctx.accounts.vote;
    require!(vote.revealed, VerdictError::NothingToClaim);
    require!(!vote.settled, VerdictError::NothingToClaim);

    if vote.choice == Some(vmarket.final_outcome) && vmarket.reward_per_juror > 0 {
        let bonds_bump = ctx.bumps.bonds_authority;
        let seeds: &[&[u8]] = &[BONDS_SEED, &[bonds_bump]];
        token::transfer(
            CpiContext::new_with_signer(
                ctx.accounts.token_program.key(),
                Transfer {
                    from: ctx.accounts.bond_vault.to_account_info(),
                    to: ctx.accounts.juror_bond_account.to_account_info(),
                    authority: ctx.accounts.bonds_authority.to_account_info(),
                },
                std::slice::from_ref(&seeds),
            ),
            vmarket.reward_per_juror,
        )?;
        ctx.accounts.juror.votes_cast += 1;
    }

    vote.settled = true;
    ctx.accounts.juror.active_disputes = ctx.accounts.juror.active_disputes.saturating_sub(1);
    Ok(())
}

#[derive(Accounts)]
pub struct RegisterJuror<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,

    #[account(seeds = [CONFIG_SEED], bump = config.bump)]
    pub config: Account<'info, Config>,

    #[account(
        init,
        payer = authority,
        space = 8 + Juror::INIT_SPACE,
        seeds = [JUROR_SEED, authority.key().as_ref()],
        bump,
    )]
    pub juror: Account<'info, Juror>,

    #[account(
        mut,
        associated_token::mint = config.bond_mint,
        associated_token::authority = authority,
    )]
    pub authority_bond_account: Box<Account<'info, TokenAccount>>,

    /// CHECK: PDA with no data, only used as the stake vault's token authority.
    #[account(seeds = [STAKES_SEED], bump)]
    pub stakes_authority: UncheckedAccount<'info>,

    #[account(
        mut,
        associated_token::mint = config.bond_mint,
        associated_token::authority = stakes_authority,
    )]
    pub stake_vault: Box<Account<'info, TokenAccount>>,

    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct SetJurorApproval<'info> {
    pub admin: Signer<'info>,

    #[account(seeds = [CONFIG_SEED], bump = config.bump)]
    pub config: Account<'info, Config>,

    #[account(
        mut,
        seeds = [JUROR_SEED, juror.authority.as_ref()],
        bump = juror.bump,
    )]
    pub juror: Account<'info, Juror>,
}

#[derive(Accounts)]
pub struct CommitVote<'info> {
    #[account(mut)]
    pub juror_authority: Signer<'info>,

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
        seeds = [JUROR_SEED, juror_authority.key().as_ref()],
        bump = juror.bump,
    )]
    pub juror: Account<'info, Juror>,

    #[account(
        init,
        payer = juror_authority,
        space = 8 + Vote::INIT_SPACE,
        seeds = [VOTE_SEED, vmarket.key().as_ref(), juror_authority.key().as_ref()],
        bump,
    )]
    pub vote: Account<'info, Vote>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct RevealVote<'info> {
    pub juror_authority: Signer<'info>,

    #[account(
        mut,
        seeds = [VMARKET_SEED, vmarket.market_id.to_le_bytes().as_ref()],
        bump = vmarket.bump,
    )]
    pub vmarket: Account<'info, VerdictMarket>,

    #[account(
        mut,
        seeds = [VOTE_SEED, vmarket.key().as_ref(), juror_authority.key().as_ref()],
        bump,
    )]
    pub vote: Account<'info, Vote>,
}

#[derive(Accounts)]
pub struct Tally<'info> {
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

    #[account(
        mut,
        associated_token::mint = config.bond_mint,
        associated_token::authority = vmarket.disputer,
    )]
    pub disputer_bond_account: Box<Account<'info, TokenAccount>>,

    pub token_program: Program<'info, Token>,
}

#[derive(Accounts)]
pub struct SettleVote<'info> {
    pub juror_authority: Signer<'info>,

    #[account(seeds = [CONFIG_SEED], bump = config.bump)]
    pub config: Account<'info, Config>,

    #[account(
        seeds = [VMARKET_SEED, vmarket.market_id.to_le_bytes().as_ref()],
        bump = vmarket.bump,
    )]
    pub vmarket: Account<'info, VerdictMarket>,

    #[account(
        mut,
        seeds = [VOTE_SEED, vmarket.key().as_ref(), juror_authority.key().as_ref()],
        bump,
    )]
    pub vote: Account<'info, Vote>,

    #[account(
        mut,
        seeds = [JUROR_SEED, juror_authority.key().as_ref()],
        bump = juror.bump,
    )]
    pub juror: Account<'info, Juror>,

    #[account(
        mut,
        associated_token::mint = config.bond_mint,
        associated_token::authority = juror_authority,
    )]
    pub juror_bond_account: Box<Account<'info, TokenAccount>>,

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
