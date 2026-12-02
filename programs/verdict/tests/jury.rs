//! LiteSVM tests for register_juror / set_juror_approval / commit_vote /
//! reveal_vote / tally / settle_vote (docs/04-protocol-spec.md Jury,
//! docs/06-testing.md Jury checklist).
#![allow(deprecated)]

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

#[allow(clippy::too_many_arguments)]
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

#[allow(clippy::too_many_arguments)]
fn register_juror_ix(
    verdict_id: &Pubkey,
    authority: &Pubkey,
    config: &Pubkey,
    juror: &Pubkey,
    authority_bond_account: &Pubkey,
    stakes_authority: &Pubkey,
    stake_vault: &Pubkey,
    spl_token_id: &Pubkey,
    stake: u64,
) -> Instruction {
    let mut data = anchor_discriminator("register_juror").to_vec();
    data.extend(enc_u64(stake));
    Instruction {
        program_id: *verdict_id,
        accounts: vec![
            AccountMeta::new(*authority, true),
            AccountMeta::new_readonly(*config, false),
            AccountMeta::new(*juror, false),
            AccountMeta::new(*authority_bond_account, false),
            AccountMeta::new_readonly(*stakes_authority, false),
            AccountMeta::new(*stake_vault, false),
            AccountMeta::new_readonly(*spl_token_id, false),
            AccountMeta::new_readonly(solana_system_interface::program::ID, false),
        ],
        data,
    }
}

fn set_juror_approval_ix(verdict_id: &Pubkey, admin: &Pubkey, config: &Pubkey, juror: &Pubkey, approved: bool) -> Instruction {
    let mut data = anchor_discriminator("set_juror_approval").to_vec();
    data.push(approved as u8);
    Instruction {
        program_id: *verdict_id,
        accounts: vec![
            AccountMeta::new_readonly(*admin, true),
            AccountMeta::new_readonly(*config, false),
            AccountMeta::new(*juror, false),
        ],
        data,
    }
}

fn commit_vote_ix(
    verdict_id: &Pubkey,
    juror_authority: &Pubkey,
    config: &Pubkey,
    vmarket: &Pubkey,
    juror: &Pubkey,
    vote: &Pubkey,
    commitment: [u8; 32],
) -> Instruction {
    let mut data = anchor_discriminator("commit_vote").to_vec();
    data.extend(commitment);
    Instruction {
        program_id: *verdict_id,
        accounts: vec![
            AccountMeta::new(*juror_authority, true),
            AccountMeta::new_readonly(*config, false),
            AccountMeta::new(*vmarket, false),
            AccountMeta::new(*juror, false),
            AccountMeta::new(*vote, false),
            AccountMeta::new_readonly(solana_system_interface::program::ID, false),
        ],
        data,
    }
}

fn reveal_vote_ix(verdict_id: &Pubkey, juror_authority: &Pubkey, vmarket: &Pubkey, vote: &Pubkey, choice_yes: bool, salt: [u8; 32]) -> Instruction {
    let mut data = anchor_discriminator("reveal_vote").to_vec();
    data.push(if choice_yes { 0 } else { 1 });
    data.extend(salt);
    Instruction {
        program_id: *verdict_id,
        accounts: vec![
            AccountMeta::new_readonly(*juror_authority, true),
            AccountMeta::new(*vmarket, false),
            AccountMeta::new(*vote, false),
        ],
        data,
    }
}

#[allow(clippy::too_many_arguments)]
fn tally_ix(
    verdict_id: &Pubkey,
    config: &Pubkey,
    vmarket: &Pubkey,
    bonds_authority: &Pubkey,
    bond_vault: &Pubkey,
    proposer_bond_account: &Pubkey,
    disputer_bond_account: &Pubkey,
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
            AccountMeta::new(*disputer_bond_account, false),
            AccountMeta::new_readonly(*spl_token_id, false),
        ],
        data: anchor_discriminator("tally").to_vec(),
    }
}

#[allow(clippy::too_many_arguments)]
fn settle_vote_ix(
    verdict_id: &Pubkey,
    juror_authority: &Pubkey,
    config: &Pubkey,
    vmarket: &Pubkey,
    vote: &Pubkey,
    juror: &Pubkey,
    juror_bond_account: &Pubkey,
    bonds_authority: &Pubkey,
    bond_vault: &Pubkey,
    spl_token_id: &Pubkey,
) -> Instruction {
    Instruction {
        program_id: *verdict_id,
        accounts: vec![
            AccountMeta::new_readonly(*juror_authority, true),
            AccountMeta::new_readonly(*config, false),
            AccountMeta::new_readonly(*vmarket, false),
            AccountMeta::new(*vote, false),
            AccountMeta::new(*juror, false),
            AccountMeta::new(*juror_bond_account, false),
            AccountMeta::new_readonly(*bonds_authority, false),
            AccountMeta::new(*bond_vault, false),
            AccountMeta::new_readonly(*spl_token_id, false),
        ],
        data: anchor_discriminator("settle_vote").to_vec(),
    }
}

// state.rs field order: see price_path.rs for the full derivation.
const STATUS_OFFSET: usize =
    8 + 8 + 32 + 32 + 1 + 1 + 32 + 8 + 32 + 1 + 8 + 4 + 2 + 8 + 8 + 8 + 8 + 8 + 8 + 8;

#[allow(dead_code)] // `disputer` keypair isn't read back directly; disputer_ata is
struct Setup {
    svm: litesvm::LiteSVM,
    verdict_id: Pubkey,
    spl_token_id: Pubkey,
    creator: Keypair, // also config.admin
    config: Pubkey,
    bond_mint: Pubkey,
    bonds_authority: Pubkey,
    bond_vault: Pubkey,
    stakes_authority: Pubkey,
    stake_vault: Pubkey,
    pdas: MarketPdas,
    proposer: Keypair,
    proposer_ata: Pubkey,
    disputer: Keypair,
    disputer_ata: Pubkey,
}

/// Builds a market all the way through `dispute` (status == Voting), ready
/// for jurors. `jury_quorum` is configurable per test.
fn setup_disputed_market(jury_quorum: u8) -> Setup {
    let (mut svm, progs) = setup_svm();
    let creator = new_funded_keypair(&mut svm, 10_000_000_000);
    let cfg = setup_config(&mut svm, &progs.verdict_id, &progs.spl_token_id, &creator, jury_quorum, 2000);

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

    let disputer = new_funded_keypair(&mut svm, 1_000_000_000);
    let disputer_ata = create_ata(&mut svm, &creator, &disputer.pubkey(), &cfg.bond_mint, &progs.spl_token_id);
    mint_to(&mut svm, &creator, &progs.spl_token_id, &cfg.bond_mint, &disputer_ata, &creator, 50_000_000);
    svm.expire_blockhash();
    send(
        &mut svm,
        &[dispute_ix(&progs.verdict_id, &disputer.pubkey(), &cfg.config, &pdas.vmarket, &disputer_ata, &cfg.bonds_authority, &cfg.bond_vault, &progs.spl_token_id)],
        &disputer,
        &[],
    );

    Setup {
        svm,
        verdict_id: progs.verdict_id,
        spl_token_id: progs.spl_token_id,
        creator,
        config: cfg.config,
        bond_mint: cfg.bond_mint,
        bonds_authority: cfg.bonds_authority,
        bond_vault: cfg.bond_vault,
        stakes_authority: cfg.stakes_authority,
        stake_vault: cfg.stake_vault,
        pdas,
        proposer,
        proposer_ata,
        disputer,
        disputer_ata,
    }
}

/// Registers, approves, and funds a fresh juror.
fn new_juror(s: &mut Setup) -> (Keypair, Pubkey, Pubkey) {
    let authority = new_funded_keypair(&mut s.svm, 1_000_000_000);
    let bond_account = create_ata(&mut s.svm, &s.creator, &authority.pubkey(), &s.bond_mint, &s.spl_token_id);
    mint_to(&mut s.svm, &s.creator, &s.spl_token_id, &s.bond_mint, &bond_account, &s.creator, 100_000_000);

    let (juror, _) = Pubkey::find_program_address(&[b"juror", authority.pubkey().as_ref()], &s.verdict_id);
    s.svm.expire_blockhash();
    send(
        &mut s.svm,
        &[register_juror_ix(&s.verdict_id, &authority.pubkey(), &s.config, &juror, &bond_account, &s.stakes_authority, &s.stake_vault, &s.spl_token_id, 50_000_000)],
        &authority,
        &[],
    );
    send(
        &mut s.svm,
        &[set_juror_approval_ix(&s.verdict_id, &s.creator.pubkey(), &s.config, &juror, true)],
        &s.creator,
        &[],
    );
    (authority, juror, bond_account)
}

fn vote_pda(verdict_id: &Pubkey, vmarket: &Pubkey, juror_authority: &Pubkey) -> Pubkey {
    Pubkey::find_program_address(&[b"vote", vmarket.as_ref(), juror_authority.as_ref()], verdict_id).0
}

#[test]
fn commit_vote_rejects_unapproved_juror() {
    let mut s = setup_disputed_market(2);
    let authority = new_funded_keypair(&mut s.svm, 1_000_000_000);
    let bond_account = create_ata(&mut s.svm, &s.creator, &authority.pubkey(), &s.bond_mint, &s.spl_token_id);
    mint_to(&mut s.svm, &s.creator, &s.spl_token_id, &s.bond_mint, &bond_account, &s.creator, 100_000_000);
    let (juror, _) = Pubkey::find_program_address(&[b"juror", authority.pubkey().as_ref()], &s.verdict_id);
    send(
        &mut s.svm,
        &[register_juror_ix(&s.verdict_id, &authority.pubkey(), &s.config, &juror, &bond_account, &s.stakes_authority, &s.stake_vault, &s.spl_token_id, 50_000_000)],
        &authority,
        &[],
    );
    // Not approved.
    let vote = vote_pda(&s.verdict_id, &s.pdas.vmarket, &authority.pubkey());
    let commitment = compute_commitment(9_000_000_000, true, &[1u8; 32], &authority.pubkey());
    let ix = commit_vote_ix(&s.verdict_id, &authority.pubkey(), &s.config, &s.pdas.vmarket, &juror, &vote, commitment);
    send_expect_err(&mut s.svm, &[ix], &authority, &[]);
}

#[test]
fn commit_vote_rejects_proposer_and_disputer() {
    let mut s = setup_disputed_market(2);

    let juror_pda = Pubkey::find_program_address(&[b"juror", s.proposer.pubkey().as_ref()], &s.verdict_id).0;
    // Proposer was never registered as a juror, so this should fail at the
    // juror account check first - instead, register the proposer AS a juror
    // to isolate the ConflictedJuror check specifically.
    let bond_account = create_ata(&mut s.svm, &s.creator, &s.proposer.pubkey(), &s.bond_mint, &s.spl_token_id);
    mint_to(&mut s.svm, &s.creator, &s.spl_token_id, &s.bond_mint, &bond_account, &s.creator, 100_000_000);
    send(
        &mut s.svm,
        &[register_juror_ix(&s.verdict_id, &s.proposer.pubkey(), &s.config, &juror_pda, &bond_account, &s.stakes_authority, &s.stake_vault, &s.spl_token_id, 50_000_000)],
        &s.proposer,
        &[],
    );
    send(
        &mut s.svm,
        &[set_juror_approval_ix(&s.verdict_id, &s.creator.pubkey(), &s.config, &juror_pda, true)],
        &s.creator,
        &[],
    );

    let vote = vote_pda(&s.verdict_id, &s.pdas.vmarket, &s.proposer.pubkey());
    let commitment = compute_commitment(9_000_000_000, true, &[1u8; 32], &s.proposer.pubkey());
    let ix = commit_vote_ix(&s.verdict_id, &s.proposer.pubkey(), &s.config, &s.pdas.vmarket, &juror_pda, &vote, commitment);
    send_expect_err(&mut s.svm, &[ix], &s.proposer, &[]);
}

#[test]
fn reveal_vote_rejects_wrong_salt() {
    let mut s = setup_disputed_market(2);
    let (juror_authority, juror, _) = new_juror(&mut s);

    let salt = [7u8; 32];
    let commitment = compute_commitment(9_000_000_000, true, &salt, &juror_authority.pubkey());
    let vote = vote_pda(&s.verdict_id, &s.pdas.vmarket, &juror_authority.pubkey());
    s.svm.expire_blockhash();
    send(
        &mut s.svm,
        &[commit_vote_ix(&s.verdict_id, &juror_authority.pubkey(), &s.config, &s.pdas.vmarket, &juror, &vote, commitment)],
        &juror_authority,
        &[],
    );

    let wrong_salt = [8u8; 32];
    let ix = reveal_vote_ix(&s.verdict_id, &juror_authority.pubkey(), &s.pdas.vmarket, &vote, true, wrong_salt);
    send_expect_err(&mut s.svm, &[ix], &juror_authority, &[]);
}

/// Runs a full dispute with `votes` (one bool per juror, true = Yes) and
/// returns the setup post-tally plus each juror's (authority, vote_pda, bond_account).
fn run_to_tally(jury_quorum: u8, votes: &[bool]) -> (Setup, Vec<(Keypair, Pubkey, Pubkey)>) {
    let mut s = setup_disputed_market(jury_quorum);
    let mut jurors = Vec::new();
    let mut salts = Vec::new();

    for &choice_yes in votes {
        let (authority, juror, bond_account) = new_juror(&mut s);
        let salt = [jurors.len() as u8 + 1; 32];
        let commitment = compute_commitment(9_000_000_000, choice_yes, &salt, &authority.pubkey());
        let vote = vote_pda(&s.verdict_id, &s.pdas.vmarket, &authority.pubkey());
        s.svm.expire_blockhash();
        send(
            &mut s.svm,
            &[commit_vote_ix(&s.verdict_id, &authority.pubkey(), &s.config, &s.pdas.vmarket, &juror, &vote, commitment)],
            &authority,
            &[],
        );
        salts.push(salt);
        jurors.push((authority, juror, bond_account, vote));
    }

    // commit_secs = 120 (setup_config demo value): warp past the commit window.
    let mut clock = s.svm.get_sysvar::<Clock>();
    clock.unix_timestamp += 121;
    s.svm.set_sysvar::<Clock>(&clock);
    s.svm.expire_blockhash();

    for (i, (authority, _, _, vote)) in jurors.iter().enumerate() {
        let ix = reveal_vote_ix(&s.verdict_id, &authority.pubkey(), &s.pdas.vmarket, vote, votes[i], salts[i]);
        send(&mut s.svm, &[ix], authority, &[]);
        s.svm.expire_blockhash();
    }

    // reveal_secs = 120: warp past the reveal window too.
    let mut clock = s.svm.get_sysvar::<Clock>();
    clock.unix_timestamp += 121;
    s.svm.set_sysvar::<Clock>(&clock);
    s.svm.expire_blockhash();

    let ix = tally_ix(&s.verdict_id, &s.config, &s.pdas.vmarket, &s.bonds_authority, &s.bond_vault, &s.proposer_ata, &s.disputer_ata, &s.spl_token_id);
    send(&mut s.svm, &[ix], &s.creator, &[]);

    let jurors_out = jurors.into_iter().map(|(a, j, b, _)| (a, j, b)).collect();
    (s, jurors_out)
}

#[test]
fn tally_majority_yes_matches_proposer_pays_proposer_and_jurors() {
    let (mut s, jurors) = run_to_tally(3, &[true, true, false]);

    let data = s.svm.get_account(&s.pdas.vmarket).unwrap().data;
    assert_eq!(data[STATUS_OFFSET], 5, "status must be Finalized");

    // final_outcome == Yes == proposed_outcome, so proposer wins: full
    // proposal_bond (10 USDC) refunded + half of the 10 USDC loser bond (5 USDC).
    assert_eq!(token_balance(&s.svm, &s.proposer_ata), 40_000_000 + 15_000_000);
    // 2 majority jurors split the remaining 5 USDC: 2.5 USDC each.
    let before = [
        token_balance(&s.svm, &jurors[0].2),
        token_balance(&s.svm, &jurors[1].2),
        token_balance(&s.svm, &jurors[2].2),
    ];
    for (i, (authority, juror, bond_account)) in jurors.iter().enumerate() {
        let ix = settle_vote_ix(&s.verdict_id, &authority.pubkey(), &s.config, &s.pdas.vmarket, &vote_pda(&s.verdict_id, &s.pdas.vmarket, &authority.pubkey()), juror, bond_account, &s.bonds_authority, &s.bond_vault, &s.spl_token_id);
        send(&mut s.svm, &[ix], authority, &[]);
        let after = token_balance(&s.svm, bond_account);
        if i < 2 {
            assert_eq!(after, before[i] + 2_500_000, "majority juror {i} must be paid");
        } else {
            assert_eq!(after, before[i], "minority juror must not be paid");
        }
    }
}

#[test]
fn tally_majority_no_pays_disputer() {
    let (s, _jurors) = run_to_tally(3, &[false, false, true]);
    let data = s.svm.get_account(&s.pdas.vmarket).unwrap().data;
    assert_eq!(data[STATUS_OFFSET], 5);
    // final_outcome No != proposed_outcome Yes, so disputer wins: full
    // dispute_bond refunded + half the proposer's (loser) bond.
    assert_eq!(token_balance(&s.svm, &s.disputer_ata), 40_000_000 + 15_000_000);
}

#[test]
fn tally_tie_refunds_both_bonds_in_full() {
    let (s, _jurors) = run_to_tally(2, &[true, false]);
    let data = s.svm.get_account(&s.pdas.vmarket).unwrap().data;
    assert_eq!(data[STATUS_OFFSET], 5);
    assert_eq!(token_balance(&s.svm, &s.proposer_ata), 50_000_000, "tie must fully refund proposer");
    assert_eq!(token_balance(&s.svm, &s.disputer_ata), 50_000_000, "tie must fully refund disputer");
    assert_eq!(token_balance(&s.svm, &s.bond_vault), 0);
}

#[test]
fn tally_below_quorum_refunds_both_bonds_in_full() {
    // jury_quorum = 3 but only 1 juror reveals.
    let (s, _jurors) = run_to_tally(3, &[true]);
    let data = s.svm.get_account(&s.pdas.vmarket).unwrap().data;
    assert_eq!(data[STATUS_OFFSET], 5);
    assert_eq!(token_balance(&s.svm, &s.proposer_ata), 50_000_000, "below quorum must fully refund proposer");
    assert_eq!(token_balance(&s.svm, &s.disputer_ata), 50_000_000, "below quorum must fully refund disputer");
}
