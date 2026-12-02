//! LiteSVM tests for `execute_settlement` (docs/04-protocol-spec.md
//! Settlement, build plan P0 day 3).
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
) -> Instruction {
    let mut data = anchor_discriminator("create_optimistic_market").to_vec();
    data.extend(enc_i64(end_ts));
    data.extend(enc_string("Did the rocket launch succeed?"));
    data.extend([9u8; 32]);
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

#[allow(clippy::too_many_arguments)]
fn propose_outcome_ix(
    verdict_id: &Pubkey,
    proposer: &Pubkey,
    config: &Pubkey,
    vmarket: &Pubkey,
    proposer_bond_account: &Pubkey,
    bonds_authority: &Pubkey,
    bond_vault: &Pubkey,
    spl_token_id: &Pubkey,
) -> Instruction {
    let mut data = anchor_discriminator("propose_outcome").to_vec();
    data.push(0); // Outcome::Yes
    Instruction {
        program_id: *verdict_id,
        accounts: vec![
            AccountMeta::new(*proposer, true),
            AccountMeta::new_readonly(*config, false),
            AccountMeta::new(*vmarket, false),
            AccountMeta::new(*proposer_bond_account, false),
            AccountMeta::new_readonly(*bonds_authority, false),
            AccountMeta::new(*bond_vault, false),
            AccountMeta::new_readonly(*spl_token_id, false),
        ],
        data,
    }
}

fn finalize_undisputed_ix(
    verdict_id: &Pubkey,
    config: &Pubkey,
    vmarket: &Pubkey,
    bonds_authority: &Pubkey,
    bond_vault: &Pubkey,
    proposer_bond_account: &Pubkey,
    spl_token_id: &Pubkey,
) -> Instruction {
    Instruction {
        program_id: *verdict_id,
        accounts: vec![
            AccountMeta::new_readonly(*config, false),
            AccountMeta::new(*vmarket, false),
            AccountMeta::new_readonly(*bonds_authority, false),
            AccountMeta::new(*bond_vault, false),
            AccountMeta::new(*proposer_bond_account, false),
            AccountMeta::new_readonly(*spl_token_id, false),
        ],
        data: anchor_discriminator("finalize_undisputed").to_vec(),
    }
}

fn execute_settlement_ix(verdict_id: &Pubkey, vmarket: &Pubkey, resolver: &Pubkey, market: &Pubkey, pm_amm_id: &Pubkey) -> Instruction {
    Instruction {
        program_id: *verdict_id,
        accounts: vec![
            AccountMeta::new(*vmarket, false),
            AccountMeta::new_readonly(*resolver, false),
            AccountMeta::new(*market, false),
            AccountMeta::new_readonly(*pm_amm_id, false),
        ],
        data: anchor_discriminator("execute_settlement").to_vec(),
    }
}

// state.rs field order through status: see price_path.rs for the full derivation.
const STATUS_OFFSET: usize =
    8 + 8 + 32 + 32 + 1 + 1 + 32 + 8 + 32 + 1 + 8 + 4 + 2 + 8 + 8 + 8 + 8 + 8 + 8 + 8;

#[test]
fn execute_settlement_resolves_pm_amm_market_and_sets_settled() {
    let (mut svm, progs) = setup_svm();
    let creator = new_funded_keypair(&mut svm, 10_000_000_000);
    let cfg = setup_config(&mut svm, &progs.verdict_id, &progs.spl_token_id, &creator, 3, 2000);

    let market_id = 9_000_000_000u64;
    let pdas = derive_market_pdas(&progs.verdict_id, &progs.pm_amm_id, &progs.mpl_id, market_id);

    let now = svm.get_sysvar::<Clock>().unix_timestamp;
    let end_ts = now + 301;
    send(
        &mut svm,
        &[create_optimistic_market_ix(&progs.verdict_id, &creator.pubkey(), &cfg.config, &pdas, &cfg.bond_mint, &progs.mpl_id, &progs.pm_amm_id, &progs.spl_token_id, end_ts)],
        &creator,
        &[],
    );

    let mut clock = svm.get_sysvar::<Clock>();
    clock.unix_timestamp = end_ts + 1;
    svm.set_sysvar::<Clock>(&clock);

    let proposer = new_funded_keypair(&mut svm, 1_000_000_000);
    let proposer_ata = create_ata(&mut svm, &creator, &proposer.pubkey(), &cfg.bond_mint, &progs.spl_token_id);
    mint_to(&mut svm, &creator, &progs.spl_token_id, &cfg.bond_mint, &proposer_ata, &creator, 50_000_000);

    send(
        &mut svm,
        &[propose_outcome_ix(&progs.verdict_id, &proposer.pubkey(), &cfg.config, &pdas.vmarket, &proposer_ata, &cfg.bonds_authority, &cfg.bond_vault, &progs.spl_token_id)],
        &proposer,
        &[],
    );

    let mut clock = svm.get_sysvar::<Clock>();
    clock.unix_timestamp = end_ts + 121; // past challenge_window_secs = 120
    svm.set_sysvar::<Clock>(&clock);
    svm.expire_blockhash();

    send(
        &mut svm,
        &[finalize_undisputed_ix(&progs.verdict_id, &cfg.config, &pdas.vmarket, &cfg.bonds_authority, &cfg.bond_vault, &proposer_ata, &progs.spl_token_id)],
        &proposer,
        &[],
    );

    svm.expire_blockhash();
    let ix = execute_settlement_ix(&progs.verdict_id, &pdas.vmarket, &pdas.resolver, &pdas.market, &progs.pm_amm_id);
    send(&mut svm, &[ix], &creator, &[]);

    let vmarket_data = svm.get_account(&pdas.vmarket).unwrap().data;
    assert_eq!(vmarket_data[STATUS_OFFSET], 6, "vmarket status must be Settled");

    let market_data = svm.get_account(&pdas.market).unwrap().data;
    // pm-AMM's Market struct grew by 64 bytes in the pooled-AMM ("Sprint 20")
    // update this crate's pinned 3faa955 commit doesn't have (see docs/09
    // D16/D17) - likely pool_yes/pool_no reserve accounting fields. The old
    // field-by-field offset comment no longer matches; this offset is
    // confirmed empirically against the live devnet program instead: create
    // a real market there, call resolve_market directly, and diff the
    // account bytes before/after to find which byte flips.
    let resolved_offset = 376;
    assert_eq!(market_data[resolved_offset], 1, "pm-AMM market must be resolved");
    assert_eq!(market_data[resolved_offset + 1], 1, "winning_side must be Yes");

    // Calling it again must fail: status is now Settled, not Finalized.
    svm.expire_blockhash();
    let ix = execute_settlement_ix(&progs.verdict_id, &pdas.vmarket, &pdas.resolver, &pdas.market, &progs.pm_amm_id);
    send_expect_err(&mut svm, &[ix], &creator, &[]);
}

#[test]
fn execute_settlement_rejects_before_finalized() {
    let (mut svm, progs) = setup_svm();
    let creator = new_funded_keypair(&mut svm, 10_000_000_000);
    let cfg = setup_config(&mut svm, &progs.verdict_id, &progs.spl_token_id, &creator, 3, 2000);

    let market_id = 9_000_000_000u64;
    let pdas = derive_market_pdas(&progs.verdict_id, &progs.pm_amm_id, &progs.mpl_id, market_id);

    let now = svm.get_sysvar::<Clock>().unix_timestamp;
    let end_ts = now + 301;
    send(
        &mut svm,
        &[create_optimistic_market_ix(&progs.verdict_id, &creator.pubkey(), &cfg.config, &pdas, &cfg.bond_mint, &progs.mpl_id, &progs.pm_amm_id, &progs.spl_token_id, end_ts)],
        &creator,
        &[],
    );

    let ix = execute_settlement_ix(&progs.verdict_id, &pdas.vmarket, &pdas.resolver, &pdas.market, &progs.pm_amm_id);
    send_expect_err(&mut svm, &[ix], &creator, &[]);
}
