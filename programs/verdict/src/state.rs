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
