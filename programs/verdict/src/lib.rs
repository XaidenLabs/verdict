#![allow(unexpected_cfgs)]
use anchor_lang::prelude::*;
use pm_amm::Side;

pub mod constants;
pub mod errors;
pub mod events;
pub mod instructions;
pub mod pyth;
pub mod state;

use instructions::*;

declare_id!("7V8txr6QSyTcLnan1Mz3YSNgAn84NPg8sZfssTYoZjZJ");

#[program]
pub mod verdict {
    use super::*;

    pub fn initialize_config(ctx: Context<InitializeConfig>, params: InitializeConfigParams) -> Result<()> {
        instructions::initialize_config::initialize_config(ctx, params)
    }

    pub fn create_market(
        ctx: Context<CreateMarket>,
        market_id: u64,
        end_ts: i64,
        name: String,
        resolver_rent_lamports: u64,
    ) -> Result<()> {
        instructions::create_market::create_market(ctx, market_id, end_ts, name, resolver_rent_lamports)
    }

    pub fn settle(ctx: Context<Settle>, market_id: u64, outcome: Side) -> Result<()> {
        instructions::settle::settle(ctx, market_id, outcome)
    }

    pub fn create_price_market(ctx: Context<CreateVerdictMarket>, args: CreatePriceMarketArgs) -> Result<()> {
        instructions::create_verdict_market::create_price_market(ctx, args)
    }

    pub fn create_optimistic_market(
        ctx: Context<CreateVerdictMarket>,
        args: CreateOptimisticMarketArgs,
    ) -> Result<()> {
        instructions::create_verdict_market::create_optimistic_market(ctx, args)
    }

    pub fn submit_price_evidence(ctx: Context<SubmitPriceEvidence>) -> Result<()> {
        instructions::price_path::submit_price_evidence(ctx)
    }

    pub fn finalize_price(ctx: Context<FinalizePrice>) -> Result<()> {
        instructions::price_path::finalize_price(ctx)
    }

    pub fn escalate_stale(ctx: Context<EscalateStale>) -> Result<()> {
        instructions::price_path::escalate_stale(ctx)
    }

    pub fn propose_outcome(ctx: Context<ProposeOutcome>, outcome: state::Outcome) -> Result<()> {
        instructions::optimistic_path::propose_outcome(ctx, outcome)
    }

    pub fn dispute(ctx: Context<Dispute>) -> Result<()> {
        instructions::optimistic_path::dispute(ctx)
    }

    pub fn finalize_undisputed(ctx: Context<FinalizeUndisputed>) -> Result<()> {
        instructions::optimistic_path::finalize_undisputed(ctx)
    }

    pub fn execute_settlement(ctx: Context<ExecuteSettlement>) -> Result<()> {
        instructions::execute_settlement::execute_settlement(ctx)
    }

    pub fn register_juror(ctx: Context<RegisterJuror>, stake: u64) -> Result<()> {
        instructions::jury::register_juror(ctx, stake)
    }

    pub fn set_juror_approval(ctx: Context<SetJurorApproval>, approved: bool) -> Result<()> {
        instructions::jury::set_juror_approval(ctx, approved)
    }

    pub fn commit_vote(ctx: Context<CommitVote>, commitment: [u8; 32]) -> Result<()> {
        instructions::jury::commit_vote(ctx, commitment)
    }

    pub fn reveal_vote(ctx: Context<RevealVote>, choice: state::Outcome, salt: [u8; 32]) -> Result<()> {
        instructions::jury::reveal_vote(ctx, choice, salt)
    }

    pub fn tally(ctx: Context<Tally>) -> Result<()> {
        instructions::jury::tally(ctx)
    }

    pub fn settle_vote(ctx: Context<SettleVote>) -> Result<()> {
        instructions::jury::settle_vote(ctx)
    }
}
