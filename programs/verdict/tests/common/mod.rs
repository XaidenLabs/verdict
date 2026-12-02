//! Shared LiteSVM test helpers (docs/06-testing.md). Each file under
//! `tests/` is its own crate, so helpers unused by a given test binary are
//! expected - hence the blanket allow.
#![allow(dead_code)]
#![allow(deprecated)] // spl_token::instruction / spl_associated_token_account::instruction re-exports

use anchor_lang::prelude::*;
use litesvm::LiteSVM;
use sha2::{Digest, Sha256};
use solana_compute_budget_interface::ComputeBudgetInstruction;
use solana_instruction::{AccountMeta, Instruction};
pub use solana_keypair::Keypair;
use solana_signer::Signer;
use solana_transaction::Transaction;
use spl_token::solana_program::program_pack::Pack;
use spl_token::state::{Account as TokenAccount, Mint};
use std::str::FromStr;

pub const PM_AMM_ID: &str = "8V872cTKfH1gC5zBvQhrQN2DXSmRNokPPjPsBE46MZNj";
pub const MPL_TOKEN_METADATA_ID: &str = "metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s";
pub const VERDICT_ID: &str = "7V8txr6QSyTcLnan1Mz3YSNgAn84NPg8sZfssTYoZjZJ";
pub const SPL_TOKEN_ID: &str = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
/// Pyth Core receiver (confirmed 2026-12-02, see docs/06-testing.md).
pub const PYTH_RECEIVER_ID: &str = "rec5EKMGg6MxZYaMdyBfgwp4d5rB9T1VQH5pJv5LtFJ";
/// SOL/USD (confirmed 2026-12-02, see docs/07-sdk-and-frontend.md).
pub const SOL_USD_FEED_ID: [u8; 32] = [
    0xef, 0x0d, 0x8b, 0x6f, 0xda, 0x2c, 0xeb, 0xa4, 0x1d, 0xa1, 0x5d, 0x40, 0x95, 0xd1, 0xda, 0x39,
    0x2a, 0x0d, 0x2f, 0x8e, 0xd0, 0xc6, 0xc7, 0xbc, 0x0f, 0x4c, 0xfa, 0xc8, 0xc2, 0x80, 0xb5, 0x6d,
];
/// BTC/USD (confirmed 2026-12-02 against Hermes's price-feeds API, see
/// sdk/src/constants.ts for the exact query/field used). The program itself
/// never hardcodes a feed - `feed_id` is an arbitrary 32 bytes the market
/// creator supplies - this test exists to demonstrate that in practice.
pub const BTC_USD_FEED_ID: [u8; 32] = [
    0xe6, 0x2d, 0xf6, 0xc8, 0xb4, 0xa8, 0x5f, 0xe1, 0xa6, 0x7d, 0xb4, 0x4d, 0xc1, 0x2d, 0xe5, 0xdb,
    0x33, 0x0f, 0x7a, 0xc6, 0x6b, 0x72, 0xdc, 0x65, 0x8a, 0xfe, 0xdf, 0x0f, 0x4a, 0x41, 0x5b, 0x43,
];

pub struct Programs {
    pub pm_amm_id: Pubkey,
    pub mpl_id: Pubkey,
    pub verdict_id: Pubkey,
    pub spl_token_id: Pubkey,
}

/// Fresh LiteSVM with all three real fixtures loaded (see fixtures/README.md
/// for how pm_amm.so / mpl_token_metadata.so / verdict.so were produced -
/// never faked, per CLAUDE.md).
pub fn setup_svm() -> (LiteSVM, Programs) {
    let mut svm = LiteSVM::new();

    let pm_amm_id = Pubkey::from_str(PM_AMM_ID).unwrap();
    let mpl_id = Pubkey::from_str(MPL_TOKEN_METADATA_ID).unwrap();
    let verdict_id = Pubkey::from_str(VERDICT_ID).unwrap();
    let spl_token_id = Pubkey::from_str(SPL_TOKEN_ID).unwrap();

    svm.add_program_from_file(pm_amm_id, "../../fixtures/pm_amm.so")
        .expect("load pm_amm.so (run `cargo build-sbf` in ../pm-amm/anchor/programs/pm_amm)");
    svm.add_program_from_file(mpl_id, "../../fixtures/mpl_token_metadata.so")
        .expect("load mpl_token_metadata.so (run `solana program dump`, see docs/06-testing.md)");
    svm.add_program_from_file(verdict_id, "../../target/deploy/verdict.so")
        .expect("load verdict.so (run `cargo build-sbf` in programs/verdict)");

    (
        svm,
        Programs {
            pm_amm_id,
            mpl_id,
            verdict_id,
            spl_token_id,
        },
    )
}

pub fn anchor_discriminator(name: &str) -> [u8; 8] {
    let digest = Sha256::digest(format!("global:{name}").as_bytes());
    let mut d = [0u8; 8];
    d.copy_from_slice(&digest[..8]);
    d
}

// Hand-rolled borsh encoding for instruction args, to avoid pulling in a
// second `borsh` crate instance alongside anchor-lang's (see docs/09 if this
// needs revisiting). borsh encodes fixed-width ints as raw little-endian
// bytes and strings as a u32 length prefix followed by UTF-8 bytes.
pub fn enc_u64(v: u64) -> [u8; 8] {
    v.to_le_bytes()
}
pub fn enc_i64(v: i64) -> [u8; 8] {
    v.to_le_bytes()
}
pub fn enc_u16(v: u16) -> [u8; 2] {
    v.to_le_bytes()
}
pub fn enc_bool(v: bool) -> [u8; 1] {
    [v as u8]
}
pub fn enc_string(s: &str) -> Vec<u8> {
    let mut v = (s.len() as u32).to_le_bytes().to_vec();
    v.extend_from_slice(s.as_bytes());
    v
}

/// pm-AMM's own TS tests budget 1.4M CU for swap/deposit (docs/02); accrual
/// math is heavy, so every transaction here raises the compute limit from
/// Solana's 200k default instead of tuning each call individually.
pub fn with_compute_budget(ixs: &[Instruction]) -> Vec<Instruction> {
    let mut v = vec![ComputeBudgetInstruction::set_compute_unit_limit(1_400_000)];
    v.extend_from_slice(ixs);
    v
}

/// Sends the transaction and returns the compute units it consumed.
pub fn send(svm: &mut LiteSVM, ixs: &[Instruction], payer: &Keypair, extra_signers: &[&Keypair]) -> u64 {
    let mut signers = vec![payer];
    signers.extend_from_slice(extra_signers);
    let tx = Transaction::new_signed_with_payer(
        &with_compute_budget(ixs),
        Some(&payer.pubkey()),
        &signers,
        svm.latest_blockhash(),
    );
    let res = svm.send_transaction(tx);
    assert!(res.is_ok(), "transaction failed: {:#?}", res.err());
    res.unwrap().compute_units_consumed
}

/// Sends the transaction and returns the error, for negative-path tests.
pub fn send_expect_err(svm: &mut LiteSVM, ixs: &[Instruction], payer: &Keypair, extra_signers: &[&Keypair]) {
    let mut signers = vec![payer];
    signers.extend_from_slice(extra_signers);
    let tx = Transaction::new_signed_with_payer(
        &with_compute_budget(ixs),
        Some(&payer.pubkey()),
        &signers,
        svm.latest_blockhash(),
    );
    let res = svm.send_transaction(tx);
    assert!(res.is_err(), "expected transaction to fail, but it succeeded");
}

/// 6-decimal mock USDC mint with the given mint authority.
pub fn create_mint(
    svm: &mut LiteSVM,
    payer: &Keypair,
    spl_token_id: &Pubkey,
    mint_authority: &Pubkey,
) -> Pubkey {
    let mint = Keypair::new();
    let rent = svm.minimum_balance_for_rent_exemption(Mint::LEN);
    let create_ix = solana_system_interface::instruction::create_account(
        &payer.pubkey(),
        &mint.pubkey(),
        rent,
        Mint::LEN as u64,
        spl_token_id,
    );
    let init_ix =
        spl_token::instruction::initialize_mint2(spl_token_id, &mint.pubkey(), mint_authority, None, 6)
            .unwrap();
    send(svm, &[create_ix, init_ix], payer, &[&mint]);
    mint.pubkey()
}

/// Create a funded token account (not an ATA - a plain owned token account,
/// which is all pm-AMM's instructions require).
pub fn create_token_account(
    svm: &mut LiteSVM,
    payer: &Keypair,
    spl_token_id: &Pubkey,
    mint: &Pubkey,
    owner: &Pubkey,
) -> Pubkey {
    let account = Keypair::new();
    let rent = svm.minimum_balance_for_rent_exemption(TokenAccount::LEN);
    let create_ix = solana_system_interface::instruction::create_account(
        &payer.pubkey(),
        &account.pubkey(),
        rent,
        TokenAccount::LEN as u64,
        spl_token_id,
    );
    let init_ix =
        spl_token::instruction::initialize_account3(spl_token_id, &account.pubkey(), mint, owner)
            .unwrap();
    send(svm, &[create_ix, init_ix], payer, &[&account]);
    account.pubkey()
}

pub fn mint_to(
    svm: &mut LiteSVM,
    payer: &Keypair,
    spl_token_id: &Pubkey,
    mint: &Pubkey,
    dest: &Pubkey,
    mint_authority: &Keypair,
    amount: u64,
) {
    let ix = spl_token::instruction::mint_to(
        spl_token_id,
        mint,
        dest,
        &mint_authority.pubkey(),
        &[],
        amount,
    )
    .unwrap();
    send(svm, &[ix], payer, &[mint_authority]);
}

pub fn token_balance(svm: &LiteSVM, account: &Pubkey) -> u64 {
    let data = svm.get_account(account).expect("account not found").data;
    TokenAccount::unpack(&data).unwrap().amount
}

pub fn new_funded_keypair(svm: &mut LiteSVM, lamports: u64) -> Keypair {
    let kp = Keypair::new();
    svm.airdrop(&kp.pubkey(), lamports).unwrap();
    kp
}

pub fn enc_i32(v: i32) -> [u8; 4] {
    v.to_le_bytes()
}

/// Matches `jury::compute_commitment` on-chain exactly (docs/04):
/// sha256(market_id_le || choice_u8 || salt[32] || juror_pubkey).
pub fn compute_commitment(market_id: u64, choice_yes: bool, salt: &[u8; 32], juror: &Pubkey) -> [u8; 32] {
    let mut hasher = Sha256::new();
    hasher.update(market_id.to_le_bytes());
    hasher.update([if choice_yes { 0 } else { 1 }]);
    hasher.update(salt);
    hasher.update(juror.as_ref());
    hasher.finalize().into()
}

pub fn account_discriminator(name: &str) -> [u8; 8] {
    let digest = Sha256::digest(format!("account:{name}").as_bytes());
    let mut d = [0u8; 8];
    d.copy_from_slice(&digest[..8]);
    d
}

/// Writes a fake `PriceUpdateV2` account directly into LiteSVM (correct
/// owner, discriminator, verification_level = Full), per docs/06-testing.md
/// - the on-chain layout is real (verified against pyth-solana-receiver-sdk
/// 2.0.0 source, docs/07), only the *data inside it* is fabricated, which is
/// the normal way to unit-test against a third-party oracle.
#[allow(clippy::too_many_arguments)]
pub fn set_fake_price_update(
    svm: &mut LiteSVM,
    address: &Pubkey,
    feed_id: [u8; 32],
    price: i64,
    conf: u64,
    exponent: i32,
    publish_time: i64,
) {
    let pyth_receiver_id: Pubkey = PYTH_RECEIVER_ID.parse().unwrap();

    let mut data = account_discriminator("PriceUpdateV2").to_vec();
    data.extend([0u8; 32]); // write_authority (unused by Verdict's checks)
    data.push(1); // VerificationLevel::Full (variant index 1; Partial{u8} is 0)
    data.extend(feed_id);
    data.extend(enc_u64(price as u64)); // price: i64, le bytes identical via cast
    data.extend(enc_u64(conf));
    data.extend(enc_i32(exponent));
    data.extend(enc_u64(publish_time as u64)); // publish_time: i64
    data.extend(enc_u64(0)); // prev_publish_time: i64
    data.extend(enc_u64(0)); // ema_price: i64
    data.extend(enc_u64(0)); // ema_conf: u64
    data.extend(enc_u64(0)); // posted_slot: u64

    let rent = svm.minimum_balance_for_rent_exemption(data.len());
    svm.set_account(
        *address,
        solana_account::Account {
            lamports: rent,
            data,
            owner: pyth_receiver_id,
            executable: false,
            rent_epoch: 0,
        },
    )
    .unwrap();
}

/// spl-associated-token-account's canonical program id (same on every cluster).
pub fn spl_ata_program_id() -> Pubkey {
    "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL".parse().unwrap()
}

/// Creates a real Associated Token Account for `owner`/`mint` and returns its
/// address (idempotent - a repeat call is a no-op rather than an error).
pub fn create_ata(
    svm: &mut LiteSVM,
    payer: &Keypair,
    owner: &Pubkey,
    mint: &Pubkey,
    spl_token_id: &Pubkey,
) -> Pubkey {
    let ata_program = spl_ata_program_id();
    let ix = spl_associated_token_account::instruction::create_associated_token_account_idempotent(
        &payer.pubkey(),
        owner,
        mint,
        spl_token_id,
    );
    send(svm, &[ix], payer, &[]);
    derive_ata(owner, mint, spl_token_id, &ata_program)
}

pub fn derive_ata(owner: &Pubkey, mint: &Pubkey, spl_token_id: &Pubkey, ata_program: &Pubkey) -> Pubkey {
    Pubkey::find_program_address(
        &[owner.as_ref(), spl_token_id.as_ref(), mint.as_ref()],
        ata_program,
    )
    .0
}

pub struct ConfigAccounts {
    pub config: Pubkey,
    pub bond_mint: Pubkey,
    pub bonds_authority: Pubkey,
    pub bond_vault: Pubkey,
    pub stakes_authority: Pubkey,
    pub stake_vault: Pubkey,
}

#[allow(clippy::too_many_arguments)]
pub fn initialize_config_ix(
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

/// Sends `initialize_config` with demo-tuned windows (docs/09) and returns
/// every account a test is likely to need next.
pub fn setup_config(
    svm: &mut LiteSVM,
    verdict_id: &Pubkey,
    spl_token_id: &Pubkey,
    admin: &Keypair,
    jury_quorum: u8,
    slash_bps: u16,
) -> ConfigAccounts {
    let ata_program = spl_ata_program_id();
    let bond_mint = create_mint(svm, admin, spl_token_id, &admin.pubkey());

    let (config, _) = Pubkey::find_program_address(&[b"config"], verdict_id);
    let (bonds_authority, _) = Pubkey::find_program_address(&[b"bonds"], verdict_id);
    let (stakes_authority, _) = Pubkey::find_program_address(&[b"stakes"], verdict_id);
    let bond_vault = derive_ata(&bonds_authority, &bond_mint, spl_token_id, &ata_program);
    let stake_vault = derive_ata(&stakes_authority, &bond_mint, spl_token_id, &ata_program);

    let ix = initialize_config_ix(
        verdict_id,
        &admin.pubkey(),
        &config,
        &bond_mint,
        &bonds_authority,
        &bond_vault,
        &stakes_authority,
        &stake_vault,
        spl_token_id,
        &ata_program,
        jury_quorum,
        slash_bps,
    );
    send(svm, &[ix], admin, &[]);

    ConfigAccounts {
        config,
        bond_mint,
        bonds_authority,
        bond_vault,
        stakes_authority,
        stake_vault,
    }
}
