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
