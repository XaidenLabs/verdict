use anchor_lang::prelude::*;

use crate::state::MarketKind;

#[event]
pub struct MarketCreated {
    pub market_id: u64,
    pub pm_market: Pubkey,
    pub kind: MarketKind,
    pub rules_hash: [u8; 32],
    pub end_ts: i64,
}
