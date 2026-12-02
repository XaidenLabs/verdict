//! LiteSVM tests for `propose_outcome` / `dispute` / `finalize_undisputed`
//! (docs/04-protocol-spec.md Optimistic path, build plan P0 day 3).
#![allow(deprecated)] // spl_associated_token_account::instruction re-export

mod common;

use anchor_lang::prelude::*;
use common::*;
use solana_instruction::{AccountMeta, Instruction};
use solana_keypair::Keypair;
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
    data.extend([9u8; 32]); // rules_hash placeholder
    data.extend(enc_u64(50_000_000)); // resolver_rent_lamports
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

fn propose_outcome_ix(
    verdict_id: &Pubkey,
    proposer: &Pubkey,
    config: &Pubkey,
    vmarket: &Pubkey,
    proposer_bond_account: &Pubkey,
    bonds_authority: &Pubkey,
    bond_vault: &Pubkey,
    spl_token_id: &Pubkey,
    outcome_yes: bool,
) -> Instruction {
    let mut data = anchor_discriminator("propose_outcome").to_vec();
    data.push(if outcome_yes { 0 } else { 1 });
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

fn dispute_ix(
    verdict_id: &Pubkey,
    disputer: &Pubkey,
    config: &Pubkey,
    vmarket: &Pubkey,
    disputer_bond_account: &Pubkey,
    bonds_authority: &Pubkey,
    bond_vault: &Pubkey,
    spl_token_id: &Pubkey,
) -> Instruction {
    Instruction {
        program_id: *verdict_id,
        accounts: vec![
            AccountMeta::new(*disputer, true),
            AccountMeta::new_readonly(*config, false),
            AccountMeta::new(*vmarket, false),
            AccountMeta::new(*disputer_bond_account, false),
            AccountMeta::new_readonly(*bonds_authority, false),
            AccountMeta::new(*bond_vault, false),
            AccountMeta::new_readonly(*spl_token_id, false),
        ],
        data: anchor_discriminator("dispute").to_vec(),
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

// state.rs field order through status: see price_path.rs for the full derivation.
const STATUS_OFFSET: usize =
    8 + 8 + 32 + 32 + 1 + 1 + 32 + 8 + 32 + 1 + 8 + 4 + 2 + 8 + 8 + 8 + 8 + 8 + 8 + 8;

struct Setup {
    svm: litesvm::LiteSVM,
    verdict_id: Pubkey,
    spl_token_id: Pubkey,
    creator: Keypair,
    config: Pubkey,
    bond_mint: Pubkey,
    bonds_authority: Pubkey,
    bond_vault: Pubkey,
    pdas: MarketPdas,
    end_ts: i64,
}

fn setup_optimistic_market() -> Setup {
    let (mut svm, progs) = setup_svm();
    let creator = new_funded_keypair(&mut svm, 10_000_000_000);
    let cfg = setup_config(&mut svm, &progs.verdict_id, &progs.spl_token_id, &creator, 3, 2000);

    let market_id = 9_000_000_000u64;
    let pdas = derive_market_pdas(&progs.verdict_id, &progs.pm_amm_id, &progs.mpl_id, market_id);

    let now = svm.get_sysvar::<Clock>().unix_timestamp;
    let end_ts = now + 301;
    let ix = create_optimistic_market_ix(
        &progs.verdict_id,
        &creator.pubkey(),
        &cfg.config,
        &pdas,
        &cfg.bond_mint,
        &progs.mpl_id,
        &progs.pm_amm_id,
        &progs.spl_token_id,
        end_ts,
    );
    send(&mut svm, &[ix], &creator, &[]);

    Setup {
        svm,
        verdict_id: progs.verdict_id,
        spl_token_id: progs.spl_token_id,
        creator,
        config: cfg.config,
        bond_mint: cfg.bond_mint,
        bonds_authority: cfg.bonds_authority,
        bond_vault: cfg.bond_vault,
        pdas,
        end_ts,
    }
}

fn warp_past_end_ts(svm: &mut litesvm::LiteSVM, end_ts: i64) {
    let mut clock = svm.get_sysvar::<Clock>();
    clock.unix_timestamp = end_ts + 1;
    svm.set_sysvar::<Clock>(&clock);
}

/// Funds a fresh wallet with an ATA holding `amount` of `s.bond_mint`.
fn funded_bonder(s: &mut Setup, amount: u64) -> (Keypair, Pubkey) {
    let wallet = new_funded_keypair(&mut s.svm, 1_000_000_000);
    let ata = create_ata(&mut s.svm, &s.creator, &wallet.pubkey(), &s.bond_mint, &s.spl_token_id);
    mint_to(&mut s.svm, &s.creator, &s.spl_token_id, &s.bond_mint, &ata, &s.creator, amount);
    (wallet, ata)
}

#[test]
fn propose_outcome_moves_bond_and_sets_deadline() {
    let mut s = setup_optimistic_market();
    warp_past_end_ts(&mut s.svm, s.end_ts);
    let (proposer, proposer_ata) = funded_bonder(&mut s, 50_000_000);

    let ix = propose_outcome_ix(
        &s.verdict_id,
        &proposer.pubkey(),
        &s.config,
        &s.pdas.vmarket,
        &proposer_ata,
        &s.bonds_authority,
        &s.bond_vault,
        &s.spl_token_id,
        true,
    );
    send(&mut s.svm, &[ix], &proposer, &[]);

    assert_eq!(token_balance(&s.svm, &proposer_ata), 40_000_000, "10 USDC bond must move");
    assert_eq!(token_balance(&s.svm, &s.bond_vault), 10_000_000);
    let data = s.svm.get_account(&s.pdas.vmarket).unwrap().data;
    assert_eq!(data[STATUS_OFFSET], 2, "status must be Proposed");
}

#[test]
fn propose_outcome_rejects_before_expiry() {
    let mut s = setup_optimistic_market();
    let (proposer, proposer_ata) = funded_bonder(&mut s, 50_000_000);

    let ix = propose_outcome_ix(
        &s.verdict_id,
        &proposer.pubkey(),
        &s.config,
        &s.pdas.vmarket,
        &proposer_ata,
        &s.bonds_authority,
        &s.bond_vault,
        &s.spl_token_id,
        true,
    );
    send_expect_err(&mut s.svm, &[ix], &proposer, &[]);
}

#[test]
fn finalize_undisputed_refunds_proposer_and_sets_outcome() {
    let mut s = setup_optimistic_market();
    warp_past_end_ts(&mut s.svm, s.end_ts);
    let (proposer, proposer_ata) = funded_bonder(&mut s, 50_000_000);

    send(
        &mut s.svm,
        &[propose_outcome_ix(&s.verdict_id, &proposer.pubkey(), &s.config, &s.pdas.vmarket, &proposer_ata, &s.bonds_authority, &s.bond_vault, &s.spl_token_id, true)],
        &proposer,
        &[],
    );

    // challenge_window_secs = 120 (setup_config demo value).
    let mut clock = s.svm.get_sysvar::<Clock>();
    clock.unix_timestamp = s.end_ts + 121;
    s.svm.set_sysvar::<Clock>(&clock);
    s.svm.expire_blockhash();

    let ix = finalize_undisputed_ix(&s.verdict_id, &s.config, &s.pdas.vmarket, &s.bonds_authority, &s.bond_vault, &proposer_ata, &s.spl_token_id);
    send(&mut s.svm, &[ix], &proposer, &[]);

    assert_eq!(token_balance(&s.svm, &proposer_ata), 50_000_000, "bond must be refunded in full");
    assert_eq!(token_balance(&s.svm, &s.bond_vault), 0);
    let data = s.svm.get_account(&s.pdas.vmarket).unwrap().data;
    assert_eq!(data[STATUS_OFFSET], 5, "status must be Finalized");
}

#[test]
fn finalize_undisputed_rejects_before_window_closes() {
    let mut s = setup_optimistic_market();
    warp_past_end_ts(&mut s.svm, s.end_ts);
    let (proposer, proposer_ata) = funded_bonder(&mut s, 50_000_000);

    send(
        &mut s.svm,
        &[propose_outcome_ix(&s.verdict_id, &proposer.pubkey(), &s.config, &s.pdas.vmarket, &proposer_ata, &s.bonds_authority, &s.bond_vault, &s.spl_token_id, true)],
        &proposer,
        &[],
    );

    let ix = finalize_undisputed_ix(&s.verdict_id, &s.config, &s.pdas.vmarket, &s.bonds_authority, &s.bond_vault, &proposer_ata, &s.spl_token_id);
    send_expect_err(&mut s.svm, &[ix], &proposer, &[]);
}

#[test]
fn dispute_moves_matching_bond_and_sets_voting() {
    let mut s = setup_optimistic_market();
    warp_past_end_ts(&mut s.svm, s.end_ts);
    let (proposer, proposer_ata) = funded_bonder(&mut s, 50_000_000);

    send(
        &mut s.svm,
        &[propose_outcome_ix(&s.verdict_id, &proposer.pubkey(), &s.config, &s.pdas.vmarket, &proposer_ata, &s.bonds_authority, &s.bond_vault, &s.spl_token_id, true)],
        &proposer,
        &[],
    );

    let (disputer, disputer_ata) = funded_bonder(&mut s, 50_000_000);
    s.svm.expire_blockhash();
    let ix = dispute_ix(&s.verdict_id, &disputer.pubkey(), &s.config, &s.pdas.vmarket, &disputer_ata, &s.bonds_authority, &s.bond_vault, &s.spl_token_id);
    send(&mut s.svm, &[ix], &disputer, &[]);

    assert_eq!(token_balance(&s.svm, &disputer_ata), 40_000_000);
    assert_eq!(token_balance(&s.svm, &s.bond_vault), 20_000_000, "both bonds now in the vault");
    let data = s.svm.get_account(&s.pdas.vmarket).unwrap().data;
    assert_eq!(data[STATUS_OFFSET], 3, "status must be Voting");
}

#[test]
fn dispute_rejects_self_dispute() {
    let mut s = setup_optimistic_market();
    warp_past_end_ts(&mut s.svm, s.end_ts);
    let (proposer, proposer_ata) = funded_bonder(&mut s, 50_000_000);

    send(
        &mut s.svm,
        &[propose_outcome_ix(&s.verdict_id, &proposer.pubkey(), &s.config, &s.pdas.vmarket, &proposer_ata, &s.bonds_authority, &s.bond_vault, &s.spl_token_id, true)],
        &proposer,
        &[],
    );

    s.svm.expire_blockhash();
    let ix = dispute_ix(&s.verdict_id, &proposer.pubkey(), &s.config, &s.pdas.vmarket, &proposer_ata, &s.bonds_authority, &s.bond_vault, &s.spl_token_id);
    send_expect_err(&mut s.svm, &[ix], &proposer, &[]);
}

#[test]
fn dispute_rejects_after_window_closes() {
    let mut s = setup_optimistic_market();
    warp_past_end_ts(&mut s.svm, s.end_ts);
    let (proposer, proposer_ata) = funded_bonder(&mut s, 50_000_000);

    send(
        &mut s.svm,
        &[propose_outcome_ix(&s.verdict_id, &proposer.pubkey(), &s.config, &s.pdas.vmarket, &proposer_ata, &s.bonds_authority, &s.bond_vault, &s.spl_token_id, true)],
        &proposer,
        &[],
    );

    let (disputer, disputer_ata) = funded_bonder(&mut s, 50_000_000);
    let mut clock = s.svm.get_sysvar::<Clock>();
    clock.unix_timestamp = s.end_ts + 121; // past challenge_window_secs = 120
    s.svm.set_sysvar::<Clock>(&clock);
    s.svm.expire_blockhash();

    let ix = dispute_ix(&s.verdict_id, &disputer.pubkey(), &s.config, &s.pdas.vmarket, &disputer_ata, &s.bonds_authority, &s.bond_vault, &s.spl_token_id);
    send_expect_err(&mut s.svm, &[ix], &disputer, &[]);
}
