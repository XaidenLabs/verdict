use anchor_lang::prelude::*;

use crate::state::{MarketKind, Outcome};

#[event]
pub struct MarketCreated {
    pub market_id: u64,
    pub pm_market: Pubkey,
    pub kind: MarketKind,
    pub rules_hash: [u8; 32],
    pub end_ts: i64,
}

#[event]
pub struct PriceEvidenceSubmitted {
    pub market_id: u64,
    pub submitter: Pubkey,
    pub price: i64,
    pub conf: u64,
    pub publish_time: i64,
}

#[event]
pub struct MarketFinalized {
    pub market_id: u64,
    pub outcome: Outcome,
}

#[event]
pub struct OutcomeProposed {
    pub market_id: u64,
    pub proposer: Pubkey,
    pub outcome: Outcome,
    pub bond: u64,
}

#[event]
pub struct Disputed {
    pub market_id: u64,
    pub disputer: Pubkey,
    pub bond: u64,
}

#[event]
pub struct MarketSettled {
    pub market_id: u64,
    pub outcome: Outcome,
    pub rules_hash: [u8; 32],
}

#[event]
pub struct VoteCommitted {
    pub market_id: u64,
    pub juror: Pubkey,
}

#[event]
pub struct VoteRevealed {
    pub market_id: u64,
    pub juror: Pubkey,
    pub choice: Outcome,
}
