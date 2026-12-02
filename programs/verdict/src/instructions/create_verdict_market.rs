use anchor_lang::prelude::*;
use anchor_lang::solana_program::instruction::{AccountMeta, Instruction};
use anchor_lang::solana_program::program::invoke_signed;
use anchor_lang::system_program::{self, Transfer};
use pm_amm::program::PmAmm;

use crate::constants::{CONFIG_SEED, RESOLVER_SEED, VMARKET_SEED};
use crate::errors::VerdictError;
use crate::events::MarketCreated;
use crate::state::{Comparator, Config, MarketKind, MarketStatus, Outcome, VerdictMarket};

#[derive(AnchorSerialize, AnchorDeserialize, Clone)]
pub struct CreatePriceMarketArgs {
    pub end_ts: i64,
    pub name: String,
    pub feed_id: [u8; 32],
    pub comparator: Comparator,
    pub threshold: i64,
    pub threshold_expo: i32,
    pub max_conf_bps: u16,
    pub max_delay_secs: i64,
    pub rules_hash: [u8; 32],
    pub resolver_rent_lamports: u64,
    /// Passed straight through to pm-AMM's `initialize_market` (bps, 5000 = 50/50).
    pub initial_price_bps: u16,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone)]
pub struct CreateOptimisticMarketArgs {
    pub end_ts: i64,
    pub name: String,
    pub rules_hash: [u8; 32],
    pub resolver_rent_lamports: u64,
    /// Passed straight through to pm-AMM's `initialize_market` (bps, 5000 = 50/50).
    pub initial_price_bps: u16,
}

fn validate_common(end_ts: i64, name: &str, now: i64) -> Result<()> {
    require!(
        end_ts > now + crate::constants::MIN_END_TS_BUFFER_SECS,
        VerdictError::InvalidEndTs
    );
    require!(
        !name.is_empty() && name.len() <= 64,
        VerdictError::InvalidName
    );
    Ok(())
}

/// docs/04-protocol-spec.md `create_price_market`.
pub fn create_price_market(ctx: Context<CreateVerdictMarket>, args: CreatePriceMarketArgs) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    validate_common(args.end_ts, &args.name, now)?;
    require!(
        args.max_delay_secs >= crate::constants::MIN_MAX_DELAY_SECS
            && args.max_delay_secs <= crate::constants::MAX_MAX_DELAY_SECS,
        VerdictError::InvalidPriceRules
    );
    require!(
        args.max_conf_bps >= crate::constants::MIN_MAX_CONF_BPS
            && args.max_conf_bps <= crate::constants::MAX_MAX_CONF_BPS,
        VerdictError::InvalidPriceRules
    );

    let market_id = next_market_id(&ctx.accounts.config);
    init_vmarket(&mut ctx.accounts.vmarket, &ctx.accounts.config, &ctx.accounts.creator, market_id, args.end_ts, args.rules_hash, MarketKind::Price);
    let vmarket = &mut ctx.accounts.vmarket;
    vmarket.feed_id = args.feed_id;
    vmarket.comparator = args.comparator;
    vmarket.threshold = args.threshold;
    vmarket.threshold_expo = args.threshold_expo;
    vmarket.max_conf_bps = args.max_conf_bps;
    vmarket.max_delay_secs = args.max_delay_secs;
    vmarket.resolver_bump = ctx.bumps.resolver;
    vmarket.bump = ctx.bumps.vmarket;
    vmarket.pm_market = ctx.accounts.market.key();

    ctx.accounts.config.market_counter += 1;

    create_pm_amm_market(
        &ctx,
        market_id,
        args.end_ts,
        args.name,
        args.initial_price_bps,
        args.resolver_rent_lamports,
    )?;

    emit!(MarketCreated {
        market_id,
        pm_market: ctx.accounts.market.key(),
        kind: MarketKind::Price,
        rules_hash: args.rules_hash,
        end_ts: args.end_ts,
    });
    Ok(())
}

/// docs/04-protocol-spec.md `create_optimistic_market`.
pub fn create_optimistic_market(
    ctx: Context<CreateVerdictMarket>,
    args: CreateOptimisticMarketArgs,
) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    validate_common(args.end_ts, &args.name, now)?;

    let market_id = next_market_id(&ctx.accounts.config);
    init_vmarket(&mut ctx.accounts.vmarket, &ctx.accounts.config, &ctx.accounts.creator, market_id, args.end_ts, args.rules_hash, MarketKind::Optimistic);
    ctx.accounts.vmarket.resolver_bump = ctx.bumps.resolver;
    ctx.accounts.vmarket.bump = ctx.bumps.vmarket;
    ctx.accounts.vmarket.pm_market = ctx.accounts.market.key();

    ctx.accounts.config.market_counter += 1;

    create_pm_amm_market(
        &ctx,
        market_id,
        args.end_ts,
        args.name,
        args.initial_price_bps,
        args.resolver_rent_lamports,
    )?;

    emit!(MarketCreated {
        market_id,
        pm_market: ctx.accounts.market.key(),
        kind: MarketKind::Optimistic,
        rules_hash: args.rules_hash,
        end_ts: args.end_ts,
    });
    Ok(())
}

fn next_market_id(config: &Account<Config>) -> u64 {
    config.id_offset + config.market_counter
}

#[allow(clippy::too_many_arguments)]
fn init_vmarket(
    vmarket: &mut Account<VerdictMarket>,
    config: &Account<Config>,
    creator: &Signer,
    market_id: u64,
    end_ts: i64,
    rules_hash: [u8; 32],
    kind: MarketKind,
) {
    vmarket.market_id = market_id;
    vmarket.creator = creator.key();
    vmarket.kind = kind;
    vmarket.rules_hash = rules_hash;
    vmarket.end_ts = end_ts;

    vmarket.feed_id = [0; 32];
    vmarket.comparator = Comparator::Gt;
    vmarket.threshold = 0;
    vmarket.threshold_expo = 0;
    vmarket.max_conf_bps = 0;
    vmarket.max_delay_secs = 0;

    vmarket.challenge_window_secs = config.challenge_window_secs;
    vmarket.price_challenge_secs = config.price_challenge_secs;
    vmarket.commit_secs = config.commit_secs;
    vmarket.reveal_secs = config.reveal_secs;
    vmarket.resolution_timeout_secs = config.resolution_timeout_secs;
    vmarket.min_proposal_bond = config.min_proposal_bond;

    vmarket.status = MarketStatus::Created;
    vmarket.escalated = false;

    vmarket.evidence_publish_time = 0;
    vmarket.evidence_price = 0;
    vmarket.evidence_conf = 0;
    vmarket.evidence_expo = 0;
    vmarket.evidence_submitter = Pubkey::default();
    vmarket.phase_deadline = 0;

    vmarket.proposer = Pubkey::default();
    vmarket.proposed_outcome = Outcome::Yes;
    vmarket.proposal_bond = 0;
    vmarket.disputer = Pubkey::default();
    vmarket.dispute_bond = 0;

    vmarket.yes_votes = 0;
    vmarket.no_votes = 0;
    vmarket.commits = 0;
    vmarket.reveals = 0;

    vmarket.final_outcome = Outcome::Yes;
    vmarket.finalized_at = 0;
    vmarket.settled_at = 0;
    vmarket.reward_per_juror = 0;
    // vmarket.resolver_bump and vmarket.bump are set by callers (bump comes
    // from the vmarket PDA's own init, resolver_bump from the resolver PDA).
}

/// Shared CPI: fund the resolver PDA, then create the pm-AMM market with it
/// as authority (docs/02-pm-amm-integration.md). Identical to
/// `instructions::create_market` (Day 1), just driven by a market_id derived
/// from `Config` instead of a caller-supplied one.
///
/// Hand-built instead of `pm_amm::cpi::initialize_market` (the generated CPI
/// binding): the `pm_amm` path dependency here is pinned to commit 3faa955,
/// but the devnet-deployed pm-AMM binary is newer and not on that commit's
/// branch - it takes a 4th `initial_price_bps: u16` arg and two more
/// accounts (`pool_yes`, `pool_no`), confirmed empirically against the real
/// devnet program (see docs/09-decisions-and-risks.md D16) since no matching
/// source is publicly available to regenerate the CPI bindings from.
#[allow(clippy::too_many_arguments)]
fn create_pm_amm_market(
    ctx: &Context<CreateVerdictMarket>,
    market_id: u64,
    end_ts: i64,
    name: String,
    initial_price_bps: u16,
    resolver_rent_lamports: u64,
) -> Result<()> {
    let a = &ctx.accounts;

    system_program::transfer(
        CpiContext::new(
            a.system_program.key(),
            Transfer {
                from: a.creator.to_account_info(),
                to: a.resolver.to_account_info(),
            },
        ),
        resolver_rent_lamports,
    )?;

    use sha2::{Digest, Sha256};
    let discriminator = Sha256::digest(b"global:initialize_market");

    let mut data = Vec::with_capacity(8 + 8 + 8 + 4 + name.len() + 2);
    data.extend_from_slice(&discriminator[..8]);
    data.extend_from_slice(&market_id.to_le_bytes());
    data.extend_from_slice(&end_ts.to_le_bytes());
    data.extend_from_slice(&(name.len() as u32).to_le_bytes());
    data.extend_from_slice(name.as_bytes());
    data.extend_from_slice(&initial_price_bps.to_le_bytes());

    let accounts = vec![
        AccountMeta::new(a.resolver.key(), true),
        AccountMeta::new(a.market.key(), false),
        AccountMeta::new_readonly(a.collateral_mint.key(), false),
        AccountMeta::new(a.yes_mint.key(), false),
        AccountMeta::new(a.no_mint.key(), false),
        AccountMeta::new(a.vault.key(), false),
        AccountMeta::new(a.pool_yes.key(), false),
        AccountMeta::new(a.pool_no.key(), false),
        AccountMeta::new(a.yes_metadata.key(), false),
        AccountMeta::new(a.no_metadata.key(), false),
        AccountMeta::new_readonly(a.token_metadata_program.key(), false),
        AccountMeta::new_readonly(a.system_program.key(), false),
        AccountMeta::new_readonly(a.token_program.key(), false),
        AccountMeta::new_readonly(a.rent.key(), false),
    ];
    let ix = Instruction { program_id: a.pm_amm_program.key(), accounts, data };

    let id = market_id.to_le_bytes();
    let seeds: &[&[u8]] = &[RESOLVER_SEED, &id, &[ctx.bumps.resolver]];
    invoke_signed(
        &ix,
        &[
            a.resolver.to_account_info(),
            a.market.to_account_info(),
            a.collateral_mint.to_account_info(),
            a.yes_mint.to_account_info(),
            a.no_mint.to_account_info(),
            a.vault.to_account_info(),
            a.pool_yes.to_account_info(),
            a.pool_no.to_account_info(),
            a.yes_metadata.to_account_info(),
            a.no_metadata.to_account_info(),
            a.token_metadata_program.to_account_info(),
            a.system_program.to_account_info(),
            a.token_program.to_account_info(),
            a.rent.to_account_info(),
        ],
        &[seeds],
    )?;
    Ok(())
}

#[derive(Accounts)]
pub struct CreateVerdictMarket<'info> {
    #[account(mut)]
    pub creator: Signer<'info>,

    #[account(mut, seeds = [CONFIG_SEED], bump = config.bump)]
    pub config: Account<'info, Config>,

    #[account(
        init,
        payer = creator,
        space = 8 + VerdictMarket::INIT_SPACE,
        seeds = [VMARKET_SEED, (config.id_offset + config.market_counter).to_le_bytes().as_ref()],
        bump,
    )]
    pub vmarket: Account<'info, VerdictMarket>,

    /// CHECK: system-owned PDA, funded in the handler; becomes pm-AMM market authority + payer
    #[account(
        mut,
        seeds = [RESOLVER_SEED, (config.id_offset + config.market_counter).to_le_bytes().as_ref()],
        bump,
    )]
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
    /// CHECK: validated by pm-AMM. pm-AMM's own YES-token pool reserve for
    /// its pooled swap feature - not part of the pm_amm crate at the commit
    /// this crate is pinned to (see D16); its seeds are `[b"pool_yes", market]`.
    #[account(mut)]
    pub pool_yes: UncheckedAccount<'info>,
    /// CHECK: validated by pm-AMM. Seeds `[b"pool_no", market]` - see `pool_yes`.
    #[account(mut)]
    pub pool_no: UncheckedAccount<'info>,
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
