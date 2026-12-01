//! Shared LiteSVM test helpers (docs/06-testing.md). Each file under
//! `tests/` is its own crate, so helpers unused by a given test binary are
//! expected - hence the blanket allow.
#![allow(dead_code)]

use anchor_lang::prelude::*;
use litesvm::LiteSVM;
use sha2::{Digest, Sha256};
use solana_compute_budget_interface::ComputeBudgetInstruction;
use solana_instruction::Instruction;
pub use solana_keypair::Keypair;
use solana_signer::Signer;
use solana_transaction::Transaction;
use spl_token::solana_program::program_pack::Pack;
use spl_token::state::{Account as TokenAccount, Mint};
use std::str::FromStr;

pub const PM_AMM_ID: &str = "8V872cTKfH1gC5zBvQhrQN2DXSmRNokPPjPsBE46MZNj";
pub const MPL_TOKEN_METADATA_ID: &str = "metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s";
pub const VERDICT_ID: &str = "Verd1ct111111111111111111111111111111111111";
pub const SPL_TOKEN_ID: &str = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";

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
