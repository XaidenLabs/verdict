//! LiteSVM tests for `create_price_market` / `create_optimistic_market`
//! (docs/04-protocol-spec.md Market creation, build plan P0 #2).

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
fn create_market_accounts(
    creator: &Pubkey,
    config: &Pubkey,
    pdas: &MarketPdas,
    collateral_mint: &Pubkey,
    mpl_id: &Pubkey,
    pm_amm_id: &Pubkey,
    spl_token_id: &Pubkey,
) -> Vec<AccountMeta> {
    vec![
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
    ]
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
    name: &str,
    max_delay_secs: i64,
    max_conf_bps: u16,
) -> Instruction {
    let mut data = anchor_discriminator("create_price_market").to_vec();
    data.extend(enc_i64(end_ts));
    data.extend(enc_string(name));
    data.extend([0u8; 32]); // feed_id (placeholder - Pyth feed id lands with submit_price_evidence)
    data.push(0); // Comparator::Gt
    data.extend(enc_i64(20_000_000_000)); // threshold: $200.00 at expo -8
    data.extend(enc_i32(-8)); // threshold_expo
    data.extend(enc_u16(max_conf_bps));
    data.extend(enc_i64(max_delay_secs));
    data.extend([7u8; 32]); // rules_hash (placeholder sha256 for this test)
    data.extend(enc_u64(50_000_000)); // resolver_rent_lamports
    data.extend(enc_u16(5000)); // initial_price_bps (50/50)

    Instruction {
        program_id: *verdict_id,
        accounts: create_market_accounts(creator, config, pdas, collateral_mint, mpl_id, pm_amm_id, spl_token_id),
        data,
    }
}

#[allow(clippy::too_many_arguments)]
fn create_optimistic_market_ix(
    verdict_id: &Pubkey,
    creator: &Pubkey,
    config: &Pubkey,
    pdas: &MarketPdas,
    collateral_mint: &Pubkey,
    mpl_id: &Pubkey,
    pm_amm_id: &Pubkey,
    spl_token_id: &Pubkey,
    end_ts: i64,
    name: &str,
) -> Instruction {
    let mut data = anchor_discriminator("create_optimistic_market").to_vec();
    data.extend(enc_i64(end_ts));
    data.extend(enc_string(name));
    data.extend([9u8; 32]); // rules_hash (placeholder)
    data.extend(enc_u64(50_000_000)); // resolver_rent_lamports
    data.extend(enc_u16(5000)); // initial_price_bps (50/50)

    Instruction {
        program_id: *verdict_id,
        accounts: create_market_accounts(creator, config, pdas, collateral_mint, mpl_id, pm_amm_id, spl_token_id),
        data,
    }
}

/// Field order from state.rs: discriminator(8) market_id(8) pm_market(32)
/// creator(32) resolver_bump(1) kind(1, enum tag).
fn vmarket_kind_byte(data: &[u8]) -> u8 {
    data[8 + 8 + 32 + 32 + 1]
}
fn vmarket_market_id(data: &[u8]) -> u64 {
    u64::from_le_bytes(data[8..16].try_into().unwrap())
}

#[test]
fn create_price_market_sets_up_vmarket_and_pm_amm_market() {
    let (mut svm, progs) = setup_svm();
    let creator = new_funded_keypair(&mut svm, 10_000_000_000);
    let cfg = setup_config(&mut svm, &progs.verdict_id, &progs.spl_token_id, &creator, 3, 2000);

    let market_id = 9_000_000_000u64; // Config.id_offset + counter(0), see setup_config
    let pdas = derive_market_pdas(&progs.verdict_id, &progs.pm_amm_id, &progs.mpl_id, market_id);

    let now = svm.get_sysvar::<Clock>().unix_timestamp;
    let ix = create_price_market_ix(
        &progs.verdict_id,
        &creator.pubkey(),
        &cfg.config,
        &pdas,
        &cfg.bond_mint,
        &progs.mpl_id,
        &progs.pm_amm_id,
        &progs.spl_token_id,
        now + 3600,
        "Will SOL be above $200?",
        60,
        50,
    );
    send(&mut svm, &[ix], &creator, &[]);

    let vmarket_data = svm.get_account(&pdas.vmarket).unwrap().data;
    assert_eq!(vmarket_market_id(&vmarket_data), market_id);
    assert_eq!(vmarket_kind_byte(&vmarket_data), 0, "kind must be Price");

    let market_data = svm.get_account(&pdas.market).unwrap().data;
    assert_eq!(
        &market_data[8..40],
        pdas.resolver.as_ref(),
        "pm-AMM market authority must be the resolver PDA"
    );

    // config.market_counter (offset 8+32+32+8+8+8+8+8+8+1+2+8 = 131) must be 1 now.
    let counter_offset = 8 + 32 + 32 + 8 + 8 + 8 + 8 + 8 + 8 + 1 + 2 + 8;
    let counter = u64::from_le_bytes(
        svm.get_account(&cfg.config).unwrap().data[counter_offset..counter_offset + 8]
            .try_into()
            .unwrap(),
    );
    assert_eq!(counter, 1, "market_counter must increment");
}

#[test]
fn create_optimistic_market_sets_kind() {
    let (mut svm, progs) = setup_svm();
    let creator = new_funded_keypair(&mut svm, 10_000_000_000);
    let cfg = setup_config(&mut svm, &progs.verdict_id, &progs.spl_token_id, &creator, 3, 2000);

    let market_id = 9_000_000_000u64;
    let pdas = derive_market_pdas(&progs.verdict_id, &progs.pm_amm_id, &progs.mpl_id, market_id);

    let now = svm.get_sysvar::<Clock>().unix_timestamp;
    let ix = create_optimistic_market_ix(
        &progs.verdict_id,
        &creator.pubkey(),
        &cfg.config,
        &pdas,
        &cfg.bond_mint,
        &progs.mpl_id,
        &progs.pm_amm_id,
        &progs.spl_token_id,
        now + 3600,
        "Did the rocket launch succeed?",
    );
    send(&mut svm, &[ix], &creator, &[]);

    let vmarket_data = svm.get_account(&pdas.vmarket).unwrap().data;
    assert_eq!(vmarket_kind_byte(&vmarket_data), 1, "kind must be Optimistic");
}

#[test]
fn create_price_market_rejects_end_ts_too_soon() {
    let (mut svm, progs) = setup_svm();
    let creator = new_funded_keypair(&mut svm, 10_000_000_000);
    let cfg = setup_config(&mut svm, &progs.verdict_id, &progs.spl_token_id, &creator, 3, 2000);

    let market_id = 9_000_000_000u64;
    let pdas = derive_market_pdas(&progs.verdict_id, &progs.pm_amm_id, &progs.mpl_id, market_id);

    let now = svm.get_sysvar::<Clock>().unix_timestamp;
    let ix = create_price_market_ix(
        &progs.verdict_id,
        &creator.pubkey(),
        &cfg.config,
        &pdas,
        &cfg.bond_mint,
        &progs.mpl_id,
        &progs.pm_amm_id,
        &progs.spl_token_id,
        now + 10, // too soon - must be > now + 300
        "Too soon",
        60,
        50,
    );
    send_expect_err(&mut svm, &[ix], &creator, &[]);
}

#[test]
fn create_price_market_rejects_bad_max_delay() {
    let (mut svm, progs) = setup_svm();
    let creator = new_funded_keypair(&mut svm, 10_000_000_000);
    let cfg = setup_config(&mut svm, &progs.verdict_id, &progs.spl_token_id, &creator, 3, 2000);

    let market_id = 9_000_000_000u64;
    let pdas = derive_market_pdas(&progs.verdict_id, &progs.pm_amm_id, &progs.mpl_id, market_id);

    let now = svm.get_sysvar::<Clock>().unix_timestamp;
    let ix = create_price_market_ix(
        &progs.verdict_id,
        &creator.pubkey(),
        &cfg.config,
        &pdas,
        &cfg.bond_mint,
        &progs.mpl_id,
        &progs.pm_amm_id,
        &progs.spl_token_id,
        now + 3600,
        "Bad max delay",
        5, // below MIN_MAX_DELAY_SECS (10)
        50,
    );
    send_expect_err(&mut svm, &[ix], &creator, &[]);
}
