//! LiteSVM tests for `initialize_config` (docs/04-protocol-spec.md Admin
//! section, build plan P0 #2).

mod common;

use anchor_lang::prelude::*;
use common::*;
use solana_instruction::{AccountMeta, Instruction};
use solana_signer::Signer as _;

fn config_ix(
    verdict_id: &Pubkey,
    admin: &Pubkey,
    config: &Pubkey,
    bond_mint: &Pubkey,
    bonds_authority: &Pubkey,
    bond_vault: &Pubkey,
    stakes_authority: &Pubkey,
    stake_vault: &Pubkey,
    spl_token_id: &Pubkey,
    spl_ata_id: &Pubkey,
    jury_quorum: u8,
    slash_bps: u16,
) -> Instruction {
    let mut data = anchor_discriminator("initialize_config").to_vec();
    data.extend(enc_u64(10_000_000)); // min_proposal_bond: 10 USDC
    data.extend(enc_i64(120)); // challenge_window_secs (demo)
    data.extend(enc_i64(60)); // price_challenge_secs (demo)
    data.extend(enc_i64(120)); // commit_secs (demo)
    data.extend(enc_i64(120)); // reveal_secs (demo)
    data.extend(enc_u64(50_000_000)); // min_juror_stake: 50 USDC
    data.push(jury_quorum);
    data.extend(enc_u16(slash_bps));
    data.extend(enc_i64(86_400)); // resolution_timeout_secs: 1 day
    data.extend(enc_u64(9_000_000_000)); // id_offset
    data.extend(enc_bool(true)); // allowlist_jurors

    Instruction {
        program_id: *verdict_id,
        accounts: vec![
            AccountMeta::new(*admin, true),
            AccountMeta::new(*config, false),
            AccountMeta::new_readonly(*bond_mint, false),
            AccountMeta::new_readonly(*bonds_authority, false),
            AccountMeta::new(*bond_vault, false),
            AccountMeta::new_readonly(*stakes_authority, false),
            AccountMeta::new(*stake_vault, false),
            AccountMeta::new_readonly(*spl_token_id, false),
            AccountMeta::new_readonly(*spl_ata_id, false),
            AccountMeta::new_readonly(solana_system_interface::program::ID, false),
        ],
        data,
    }
}

/// spl-associated-token-account's canonical program id (same on every cluster).
fn spl_ata_program_id() -> Pubkey {
    "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL".parse().unwrap()
}

fn derive_ata(owner: &Pubkey, mint: &Pubkey, spl_token_id: &Pubkey, ata_program: &Pubkey) -> Pubkey {
    Pubkey::find_program_address(
        &[owner.as_ref(), spl_token_id.as_ref(), mint.as_ref()],
        ata_program,
    )
    .0
}

#[test]
fn initialize_config_creates_vaults() {
    let (mut svm, progs) = setup_svm();
    let verdict_id = progs.verdict_id;
    let spl_token_id = progs.spl_token_id;
    let ata_program = spl_ata_program_id();

    let admin = new_funded_keypair(&mut svm, 10_000_000_000);
    let bond_mint = create_mint(&mut svm, &admin, &spl_token_id, &admin.pubkey());

    let (config, _) = Pubkey::find_program_address(&[b"config"], &verdict_id);
    let (bonds_authority, _) = Pubkey::find_program_address(&[b"bonds"], &verdict_id);
    let (stakes_authority, _) = Pubkey::find_program_address(&[b"stakes"], &verdict_id);
    let bond_vault = derive_ata(&bonds_authority, &bond_mint, &spl_token_id, &ata_program);
    let stake_vault = derive_ata(&stakes_authority, &bond_mint, &spl_token_id, &ata_program);

    let ix = config_ix(
        &verdict_id,
        &admin.pubkey(),
        &config,
        &bond_mint,
        &bonds_authority,
        &bond_vault,
        &stakes_authority,
        &stake_vault,
        &spl_token_id,
        &ata_program,
        3,    // jury_quorum
        2000, // slash_bps = 20%
    );
    send(&mut svm, &[ix], &admin, &[]);

    // Config fields: discriminator(8) admin(32) bond_mint(32) ...
    let acct = svm.get_account(&config).unwrap();
    assert_eq!(&acct.data[8..40], admin.pubkey().as_ref(), "admin must be the signer");
    assert_eq!(&acct.data[40..72], bond_mint.as_ref(), "bond_mint must match");

    // market_counter starts at 0; offset follows admin(32)+bond_mint(32)+
    // min_proposal_bond(8)+challenge_window_secs(8)+price_challenge_secs(8)+
    // commit_secs(8)+reveal_secs(8)+min_juror_stake(8)+jury_quorum(1)+slash_bps(2)+
    // resolution_timeout_secs(8) = 123, plus discriminator(8) = 131.
    let market_counter_offset = 8 + 32 + 32 + 8 + 8 + 8 + 8 + 8 + 8 + 1 + 2 + 8;
    let counter = u64::from_le_bytes(
        acct.data[market_counter_offset..market_counter_offset + 8]
            .try_into()
            .unwrap(),
    );
    assert_eq!(counter, 0, "market_counter must start at 0");

    assert_eq!(token_balance(&svm, &bond_vault), 0, "bond vault starts empty");
    assert_eq!(token_balance(&svm, &stake_vault), 0, "stake vault starts empty");
}

#[test]
fn initialize_config_rejects_zero_quorum() {
    let (mut svm, progs) = setup_svm();
    let verdict_id = progs.verdict_id;
    let spl_token_id = progs.spl_token_id;
    let ata_program = spl_ata_program_id();

    let admin = new_funded_keypair(&mut svm, 10_000_000_000);
    let bond_mint = create_mint(&mut svm, &admin, &spl_token_id, &admin.pubkey());

    let (config, _) = Pubkey::find_program_address(&[b"config"], &verdict_id);
    let (bonds_authority, _) = Pubkey::find_program_address(&[b"bonds"], &verdict_id);
    let (stakes_authority, _) = Pubkey::find_program_address(&[b"stakes"], &verdict_id);
    let bond_vault = derive_ata(&bonds_authority, &bond_mint, &spl_token_id, &ata_program);
    let stake_vault = derive_ata(&stakes_authority, &bond_mint, &spl_token_id, &ata_program);

    let ix = config_ix(
        &verdict_id,
        &admin.pubkey(),
        &config,
        &bond_mint,
        &bonds_authority,
        &bond_vault,
        &stakes_authority,
        &stake_vault,
        &spl_token_id,
        &ata_program,
        0, // invalid: jury_quorum must be > 0
        2000,
    );
    send_expect_err(&mut svm, &[ix], &admin, &[]);
}
