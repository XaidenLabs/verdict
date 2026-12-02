use anchor_lang::prelude::*;

/// PDA `[b"config"]` (docs/03-architecture.md). Params here are copied into
/// each `VerdictMarket` at creation, so changing `Config` later never
/// changes the rules of a market that already exists.
#[account]
#[derive(InitSpace)]
pub struct Config {
    /// Can update params and manage the juror allowlist (MVP). Never resolves
    /// a market directly - see docs/03 Security model.
    pub admin: Pubkey,
    /// USDC (6 decimals). Used for both bonds and juror stakes.
    pub bond_mint: Pubkey,
    pub min_proposal_bond: u64,
    pub challenge_window_secs: i64,
    pub price_challenge_secs: i64,
    pub commit_secs: i64,
    pub reveal_secs: i64,
    pub min_juror_stake: u64,
    pub jury_quorum: u8,
    pub slash_bps: u16,
    pub resolution_timeout_secs: i64,
    /// Next Verdict market id = `id_offset + market_counter`.
    pub market_counter: u64,
    /// High base for pm-AMM ids, so Verdict's ids don't collide with the
    /// global namespace other creators also write into (docs/02).
    pub id_offset: u64,
    pub allowlist_jurors: bool,
    pub bump: u8,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, Debug, InitSpace)]
pub enum MarketKind {
    Price,
    Optimistic,
}

/// docs/03-architecture.md state machine.
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, Debug, InitSpace)]
pub enum MarketStatus {
    Created,
    PriceProposed,
    Proposed,
    Voting,
    Revealing,
    Finalized,
    Settled,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, Debug, InitSpace)]
pub enum Comparator {
    Gt,
    Gte,
    Lt,
    Lte,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, Debug, InitSpace)]
pub enum Outcome {
    Yes,
    No,
}

/// PDA `[b"vmarket", market_id.to_le_bytes()]` (docs/03-architecture.md).
/// `market_id` is the same id pm-AMM's own `Market` PDA uses.
#[account]
#[derive(InitSpace)]
pub struct VerdictMarket {
    pub market_id: u64,
    pub pm_market: Pubkey,
    pub creator: Pubkey,
    pub resolver_bump: u8,
    pub kind: MarketKind,
    pub rules_hash: [u8; 32],
    pub end_ts: i64,

    // Price rules (kind == Price). Zeroed for Optimistic markets.
    pub feed_id: [u8; 32],
    pub comparator: Comparator,
    pub threshold: i64,
    pub threshold_expo: i32,
    pub max_conf_bps: u16,
    pub max_delay_secs: i64,

    // Copied from Config at creation time, so a later `update_config` never
    // changes the rules of a market that already exists (docs/03).
    pub challenge_window_secs: i64,
    pub price_challenge_secs: i64,
    pub commit_secs: i64,
    pub reveal_secs: i64,
    pub resolution_timeout_secs: i64,
    pub min_proposal_bond: u64,

    pub status: MarketStatus,
    pub escalated: bool,

    // Price-path evidence.
    pub evidence_publish_time: i64,
    pub evidence_price: i64,
    pub evidence_conf: u64,
    pub evidence_expo: i32,
    pub evidence_submitter: Pubkey,

    pub phase_deadline: i64,

    // Optimistic-path proposal/dispute.
    pub proposer: Pubkey,
    pub proposed_outcome: Outcome,
    pub proposal_bond: u64,
    pub disputer: Pubkey,
    pub dispute_bond: u64,

    // Jury tallies.
    pub yes_votes: u16,
    pub no_votes: u16,
    pub commits: u16,
    pub reveals: u16,

    pub final_outcome: Outcome,
    pub finalized_at: i64,
    pub settled_at: i64,

    pub bump: u8,

    /// Set by `tally` when the jury decides the dispute, consumed by
    /// `settle_vote` (docs/04 "split equally among them"). Zero when the
    /// market was decided without a vote split (quorum not met or a tie).
    pub reward_per_juror: u64,
}

/// PDA `[b"juror", authority]` (docs/03-architecture.md).
#[account]
#[derive(InitSpace)]
pub struct Juror {
    pub authority: Pubkey,
    pub stake: u64,
    pub active_disputes: u16,
    /// MVP allowlist (docs/04): false until `set_juror_approval` turns it on.
    pub approved: bool,
    pub votes_cast: u32,
    pub slashed_total: u64,
    pub bump: u8,
}

/// PDA `[b"vote", vmarket, juror]` (docs/03-architecture.md). No stored bump:
/// accessed rarely enough per vote that recomputing it canonically each call
/// is cheap, and it keeps this account exactly the fields docs/03 lists.
#[account]
#[derive(InitSpace)]
pub struct Vote {
    pub commitment: [u8; 32],
    pub revealed: bool,
    pub choice: Option<Outcome>,
    pub settled: bool,
}
