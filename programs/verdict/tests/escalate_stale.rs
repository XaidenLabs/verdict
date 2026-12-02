//! LiteSVM tests for `escalate_stale` (docs/04-protocol-spec.md Fallbacks).
#![allow(deprecated)]

mod common;

use anchor_lang::prelude::*;
use common::*;
use solana_instruction::{AccountMeta, Instruction};
use solana_signer::Signer as _;

struct MarketPdas {
    vmarket: Pubkey,
    resolver: Pubkey,
    market: Pubkey,
    yes_mint: Pubkey,
    no_mint: Pubkey,
    vault: Pubkey,
    pool_yes: Pubkey,
    pool_no: Pubkey,
    yes_metadata: Pubkey,
    no_metadata: Pubkey,
}

fn derive_market_pdas(verdict_id: &Pubkey, pm_amm_id: &Pubkey, mpl_id: &Pubkey, market_id: u64) -> MarketPdas {
    let id = market_id.to_le_bytes();
    let (vmarket, _) = Pubkey::find_program_address(&[b"vmarket", &id], verdict_id);
    let (resolver, _) = Pubkey::find_program_address(&[b"resolver", &id], verdict_id);
    let (market, _) = Pubkey::find_program_address(&[b"market", &id], pm_amm_id);
    let (yes_mint, _) = Pubkey::find_program_address(&[b"yes_mint", market.as_ref()], pm_amm_id);
    let (no_mint, _) = Pubkey::find_program_address(&[b"no_mint", market.as_ref()], pm_amm_id);
    let (vault, _) = Pubkey::find_program_address(&[b"vault", market.as_ref()], pm_amm_id);
    let (pool_yes, _) = Pubkey::find_program_address(&[b"pool_yes", market.as_ref()], pm_amm_id);
    let (pool_no, _) = Pubkey::find_program_address(&[b"pool_no", market.as_ref()], pm_amm_id);
    let (yes_metadata, _) =
        Pubkey::find_program_address(&[b"metadata", mpl_id.as_ref(), yes_mint.as_ref()], mpl_id);
    let (no_metadata, _) =
        Pubkey::find_program_address(&[b"metadata", mpl_id.as_ref(), no_mint.as_ref()], mpl_id);
    MarketPdas {
        vmarket,
        resolver,
        market,
        yes_mint,
        no_mint,
        vault,
        pool_yes,
        pool_no,
        yes_metadata,
        no_metadata,
    }
}

#[allow(clippy::too_many_arguments)]
fn create_price_market_ix(
    verdict_id: &Pubkey,
    creator: &Pubkey,
    config: &Pubkey,
    pdas: &MarketPdas,
    collateral_mint: &Pubkey,
    mpl_id: &Pubkey,
    pm_amm_id: &Pubkey,
    spl_token_id: &Pubkey,
    end_ts: i64,
    max_delay_secs: i64,
) -> Instruction {
    let mut data = anchor_discriminator("create_price_market").to_vec();
    data.extend(enc_i64(end_ts));
    data.extend(enc_string("Will SOL be above $200?"));
    data.extend(SOL_USD_FEED_ID);
    data.push(0); // Gt
    data.extend(enc_i64(20_000_000_000));
    data.extend(enc_i32(-8));
    data.extend(enc_u16(50));
    data.extend(enc_i64(max_delay_secs));
    data.extend([7u8; 32]);
    data.extend(enc_u64(50_000_000));
    data.extend(enc_u16(5000)); // initial_price_bps (50/50)
    Instruction {
        program_id: *verdict_id,
        accounts: vec![
            AccountMeta::new(*creator, true),
            AccountMeta::new(*config, false),
            AccountMeta::new(pdas.vmarket, false),
            AccountMeta::new(pdas.resolver, false),
            AccountMeta::new(pdas.market, false),
            AccountMeta::new_readonly(*collateral_mint, false),
            AccountMeta::new(pdas.yes_mint, false),
            AccountMeta::new(pdas.no_mint, false),
            AccountMeta::new(pdas.vault, false),
            AccountMeta::new(pdas.pool_yes, false),
            AccountMeta::new(pdas.pool_no, false),
            AccountMeta::new(pdas.yes_metadata, false),
            AccountMeta::new(pdas.no_metadata, false),
            AccountMeta::new_readonly(*mpl_id, false),
            AccountMeta::new_readonly(*pm_amm_id, false),
            AccountMeta::new_readonly(solana_system_interface::program::ID, false),
            AccountMeta::new_readonly(*spl_token_id, false),
            AccountMeta::new_readonly(solana_sdk_ids::sysvar::rent::ID, false),
        ],
        data,
    }
}

fn escalate_stale_ix(verdict_id: &Pubkey, vmarket: &Pubkey) -> Instruction {
    Instruction {
        program_id: *verdict_id,
        accounts: vec![AccountMeta::new(*vmarket, false)],
        data: anchor_discriminator("escalate_stale").to_vec(),
    }
}

// state.rs field order: see price_path.rs for the full derivation.
const STATUS_OFFSET: usize =
    8 + 8 + 32 + 32 + 1 + 1 + 32 + 8 + 32 + 1 + 8 + 4 + 2 + 8 + 8 + 8 + 8 + 8 + 8 + 8;
const ESCALATED_OFFSET: usize = STATUS_OFFSET + 1;

#[test]
fn escalate_stale_sets_flag_after_max_delay() {
    let (mut svm, progs) = setup_svm();
    let creator = new_funded_keypair(&mut svm, 10_000_000_000);
    let cfg = setup_config(&mut svm, &progs.verdict_id, &progs.spl_token_id, &creator, 3, 2000);

    let market_id = 9_000_000_000u64;
    let pdas = derive_market_pdas(&progs.verdict_id, &progs.pm_amm_id, &progs.mpl_id, market_id);

    let now = svm.get_sysvar::<Clock>().unix_timestamp;
    let end_ts = now + 301;
    let max_delay_secs = 60;
    send(
        &mut svm,
        &[create_price_market_ix(&progs.verdict_id, &creator.pubkey(), &cfg.config, &pdas, &cfg.bond_mint, &progs.mpl_id, &progs.pm_amm_id, &progs.spl_token_id, end_ts, max_delay_secs)],
        &creator,
        &[],
    );

    let mut clock = svm.get_sysvar::<Clock>();
    clock.unix_timestamp = end_ts + max_delay_secs + 1;
    svm.set_sysvar::<Clock>(&clock);

    send(&mut svm, &[escalate_stale_ix(&progs.verdict_id, &pdas.vmarket)], &creator, &[]);

    let data = svm.get_account(&pdas.vmarket).unwrap().data;
    assert_eq!(data[STATUS_OFFSET], 0, "status stays Created");
    assert_eq!(data[ESCALATED_OFFSET], 1, "escalated must be true");
}

#[test]
fn escalate_stale_rejects_before_max_delay_elapsed() {
    let (mut svm, progs) = setup_svm();
    let creator = new_funded_keypair(&mut svm, 10_000_000_000);
    let cfg = setup_config(&mut svm, &progs.verdict_id, &progs.spl_token_id, &creator, 3, 2000);

    let market_id = 9_000_000_000u64;
    let pdas = derive_market_pdas(&progs.verdict_id, &progs.pm_amm_id, &progs.mpl_id, market_id);

    let now = svm.get_sysvar::<Clock>().unix_timestamp;
    let end_ts = now + 301;
    send(
        &mut svm,
        &[create_price_market_ix(&progs.verdict_id, &creator.pubkey(), &cfg.config, &pdas, &cfg.bond_mint, &progs.mpl_id, &progs.pm_amm_id, &progs.spl_token_id, end_ts, 60)],
        &creator,
        &[],
    );

    let ix = escalate_stale_ix(&progs.verdict_id, &pdas.vmarket);
    send_expect_err(&mut svm, &[ix], &creator, &[]);
}
