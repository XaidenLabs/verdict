use anchor_lang::prelude::*;
use pyth_solana_receiver_sdk::price_update::{PriceUpdateV2, VerificationLevel};

use crate::constants::VMARKET_SEED;
use crate::errors::VerdictError;
use crate::events::{MarketFinalized, PriceEvidenceSubmitted};
use crate::pyth;
use crate::state::{MarketKind, MarketStatus, VerdictMarket};

/// docs/04-protocol-spec.md `submit_price_evidence`. Anyone may call this,
/// any number of times before the window closes - "earliest valid price
/// wins" means a later caller can only replace the stored evidence with a
/// *strictly earlier* `publish_time`, never a more convenient one.
pub fn submit_price_evidence(ctx: Context<SubmitPriceEvidence>) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let vmarket = &mut ctx.accounts.vmarket;
    let price_update = &ctx.accounts.price_update;

    require!(vmarket.kind == MarketKind::Price, VerdictError::WrongMarketKind);
    require!(now >= vmarket.end_ts, VerdictError::NotExpired);
    require!(
        vmarket.status == MarketStatus::Created || vmarket.status == MarketStatus::PriceProposed,
        VerdictError::WrongStatus
    );
    if vmarket.status == MarketStatus::PriceProposed {
        require!(now < vmarket.phase_deadline, VerdictError::WindowClosed);
    }

    require!(
        price_update.verification_level == VerificationLevel::Full,
        VerdictError::UnverifiedPrice
    );
    require!(
        price_update.price_message.feed_id == vmarket.feed_id,
        VerdictError::FeedMismatch
    );

    let publish_time = price_update.price_message.publish_time;
    require!(
        publish_time >= vmarket.end_ts && publish_time <= vmarket.end_ts + vmarket.max_delay_secs,
        VerdictError::PublishTimeOutOfRange
    );

    let price = price_update.price_message.price;
    let conf = price_update.price_message.conf;
    require!(
        (conf as u128) * 10_000 <= (price.unsigned_abs() as u128) * (vmarket.max_conf_bps as u128),
        VerdictError::ConfidenceTooWide
    );

    if vmarket.status == MarketStatus::PriceProposed {
        require!(publish_time < vmarket.evidence_publish_time, VerdictError::NotEarlier);
    }

    vmarket.evidence_price = price;
    vmarket.evidence_conf = conf;
    vmarket.evidence_expo = price_update.price_message.exponent;
    vmarket.evidence_publish_time = publish_time;
    vmarket.evidence_submitter = ctx.accounts.submitter.key();

    if vmarket.status == MarketStatus::Created {
        vmarket.status = MarketStatus::PriceProposed;
        vmarket.phase_deadline = now + vmarket.price_challenge_secs;
    }

    emit!(PriceEvidenceSubmitted {
        market_id: vmarket.market_id,
        submitter: ctx.accounts.submitter.key(),
        price,
        conf,
        publish_time,
    });
    Ok(())
}

/// docs/04-protocol-spec.md `finalize_price`. Permissionless.
pub fn finalize_price(ctx: Context<FinalizePrice>) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let vmarket = &mut ctx.accounts.vmarket;

    require!(vmarket.status == MarketStatus::PriceProposed, VerdictError::WrongStatus);
    require!(now >= vmarket.phase_deadline, VerdictError::WindowOpen);

    let rescaled = pyth::rescale(vmarket.evidence_price, vmarket.evidence_expo, vmarket.threshold_expo)?;
    let outcome = if pyth::compare(rescaled, vmarket.comparator, vmarket.threshold) {
        crate::state::Outcome::Yes
    } else {
        crate::state::Outcome::No
    };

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
pub struct SubmitPriceEvidence<'info> {
    pub submitter: Signer<'info>,

    #[account(
        mut,
        seeds = [VMARKET_SEED, vmarket.market_id.to_le_bytes().as_ref()],
        bump = vmarket.bump,
    )]
    pub vmarket: Account<'info, VerdictMarket>,

    pub price_update: Account<'info, PriceUpdateV2>,
}

#[derive(Accounts)]
pub struct FinalizePrice<'info> {
    #[account(
        mut,
        seeds = [VMARKET_SEED, vmarket.market_id.to_le_bytes().as_ref()],
        bump = vmarket.bump,
    )]
    pub vmarket: Account<'info, VerdictMarket>,
}

/// docs/04-protocol-spec.md "Fallbacks" `escalate_stale`. Permissionless.
/// A price market with no valid evidence by `end_ts + max_delay_secs` moves
/// to the optimistic path - `kind` stays `Price` (it's the market's
/// identity), but `escalated = true` makes every optimistic-path check
/// (`propose_outcome` etc.) treat it as eligible.
pub fn escalate_stale(ctx: Context<EscalateStale>) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let vmarket = &mut ctx.accounts.vmarket;

    require!(vmarket.kind == MarketKind::Price, VerdictError::WrongMarketKind);
    require!(vmarket.status == MarketStatus::Created, VerdictError::WrongStatus);
    require!(
        now > vmarket.end_ts + vmarket.max_delay_secs,
        VerdictError::WindowOpen
    );

    vmarket.escalated = true;
    Ok(())
}

#[derive(Accounts)]
pub struct EscalateStale<'info> {
    #[account(
        mut,
        seeds = [VMARKET_SEED, vmarket.market_id.to_le_bytes().as_ref()],
        bump = vmarket.bump,
    )]
    pub vmarket: Account<'info, VerdictMarket>,
}
