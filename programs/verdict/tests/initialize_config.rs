//! LiteSVM tests for `initialize_config` (docs/04-protocol-spec.md Admin
//! section, build plan P0 #2).

mod common;

use anchor_lang::prelude::*;
use common::*;
use solana_signer::Signer as _;

#[test]
fn initialize_config_creates_vaults() {
    let (mut svm, progs) = setup_svm();
    let admin = new_funded_keypair(&mut svm, 10_000_000_000);

    let cfg = setup_config(&mut svm, &progs.verdict_id, &progs.spl_token_id, &admin, 3, 2000);

    // Config fields: discriminator(8) admin(32) bond_mint(32) ...
    let acct = svm.get_account(&cfg.config).unwrap();
    assert_eq!(&acct.data[8..40], admin.pubkey().as_ref(), "admin must be the signer");
    assert_eq!(&acct.data[40..72], cfg.bond_mint.as_ref(), "bond_mint must match");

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

    assert_eq!(token_balance(&svm, &cfg.bond_vault), 0, "bond vault starts empty");
    assert_eq!(token_balance(&svm, &cfg.stake_vault), 0, "stake vault starts empty");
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

    let ix = initialize_config_ix(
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
