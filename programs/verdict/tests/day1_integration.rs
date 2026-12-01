//! Day 1 gate (CLAUDE.md): Verdict `create_market` (CPI) -> deposit -> swap
//! -> warp clock -> `settle` (CPI) -> `claim_winnings` pays out.
//!
//! Fixtures are loaded from .so files (see fixtures/README.md for how they
//! were produced) rather than faked, per CLAUDE.md's "never fake anything".
#![allow(deprecated)] // spl_token::instruction re-exports spl-token-interface

use anchor_lang::prelude::*;
use litesvm::LiteSVM;
use sha2::{Digest, Sha256};
use solana_compute_budget_interface::ComputeBudgetInstruction;
use solana_instruction::{AccountMeta, Instruction};
use solana_keypair::Keypair;
use solana_signer::Signer;
use solana_transaction::Transaction;
use spl_token::solana_program::program_pack::Pack;
use spl_token::state::{Account as TokenAccount, Mint};
use std::str::FromStr;

const PM_AMM_ID: &str = "8V872cTKfH1gC5zBvQhrQN2DXSmRNokPPjPsBE46MZNj";
const MPL_TOKEN_METADATA_ID: &str = "metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s";
const VERDICT_ID: &str = "Verd1ct111111111111111111111111111111111111";
const SPL_TOKEN_ID: &str = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";

fn anchor_discriminator(name: &str) -> [u8; 8] {
    let digest = Sha256::digest(format!("global:{name}").as_bytes());
    let mut d = [0u8; 8];
    d.copy_from_slice(&digest[..8]);
    d
}

// Hand-rolled borsh encoding for instruction args, to avoid pulling in a
// second `borsh` crate instance alongside anchor-lang's (see docs/09 if this
// needs revisiting). borsh encodes fixed-width ints as raw little-endian
// bytes and strings as a u32 length prefix followed by UTF-8 bytes.
fn enc_u64(v: u64) -> [u8; 8] {
    v.to_le_bytes()
}
fn enc_i64(v: i64) -> [u8; 8] {
    v.to_le_bytes()
}
fn enc_string(s: &str) -> Vec<u8> {
    let mut v = (s.len() as u32).to_le_bytes().to_vec();
    v.extend_from_slice(s.as_bytes());
    v
}

/// pm-AMM's `Side` enum (Yes | No) borsh-encodes as a single variant-index byte.
#[derive(Clone, Copy)]
enum Side {
    Yes,
}
impl Side {
    fn to_byte(self) -> u8 {
        match self {
            Side::Yes => 0,
        }
    }
}

struct Ctx {
    svm: LiteSVM,
    payer: Keypair,
    pm_amm_id: Pubkey,
    mpl_id: Pubkey,
    verdict_id: Pubkey,
    spl_token_id: Pubkey,
    collateral_mint: Pubkey,
}

fn setup() -> Ctx {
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

    let payer = Keypair::new();
    svm.airdrop(&payer.pubkey(), 10_000_000_000).unwrap();

    // 6-decimal mock USDC mint, mint authority = payer.
    let collateral_mint = Keypair::new();
    let mint_rent = svm.minimum_balance_for_rent_exemption(Mint::LEN);
    let create_mint_ix = solana_system_interface::instruction::create_account(
        &payer.pubkey(),
        &collateral_mint.pubkey(),
        mint_rent,
        Mint::LEN as u64,
        &spl_token_id,
    );
    let init_mint_ix = spl_token::instruction::initialize_mint2(
        &spl_token_id,
        &collateral_mint.pubkey(),
        &payer.pubkey(),
        None,
        6,
    )
    .unwrap();
    send(
        &mut svm,
        &[create_mint_ix, init_mint_ix],
        &payer,
        &[&collateral_mint],
    );

    Ctx {
        svm,
        payer,
        pm_amm_id,
        mpl_id,
        verdict_id,
        spl_token_id,
        collateral_mint: collateral_mint.pubkey(),
    }
}

/// pm-AMM's own TS tests budget 1.4M CU for swap/deposit (docs/02); accrual
/// math is heavy, so every transaction here raises the compute limit from
/// Solana's 200k default instead of tuning each call individually.
fn with_compute_budget(ixs: &[Instruction]) -> Vec<Instruction> {
    let mut v = vec![ComputeBudgetInstruction::set_compute_unit_limit(1_400_000)];
    v.extend_from_slice(ixs);
    v
}

/// Sends the transaction and returns the compute units it consumed.
fn send(svm: &mut LiteSVM, ixs: &[Instruction], payer: &Keypair, extra_signers: &[&Keypair]) -> u64 {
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

/// Create a funded token account (not an ATA - a plain owned token account,
/// which is all pm-AMM's instructions require).
fn create_token_account(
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

fn mint_to(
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

fn token_balance(svm: &LiteSVM, account: &Pubkey) -> u64 {
    let data = svm.get_account(account).expect("account not found").data;
    TokenAccount::unpack(&data).unwrap().amount
}

#[test]
fn day1_create_deposit_swap_warp_settle_claim() {
    let Ctx {
        mut svm,
        payer,
        pm_amm_id,
        mpl_id,
        verdict_id,
        spl_token_id,
        collateral_mint,
    } = setup();

    let market_id: u64 = 9_000_000_001; // Verdict's high-range id namespace (docs/03)
    let now = svm.get_sysvar::<Clock>().unix_timestamp;
    let end_ts = now + 3600;
    let resolver_rent_lamports: u64 = 50_000_000; // ~0.05 SOL budget (docs/02)

    let id_bytes = market_id.to_le_bytes();
    let (resolver, _resolver_bump) =
        Pubkey::find_program_address(&[b"resolver", &id_bytes], &verdict_id);
    let (market, _market_bump) = Pubkey::find_program_address(&[b"market", &id_bytes], &pm_amm_id);
    let (yes_mint, _) = Pubkey::find_program_address(&[b"yes_mint", market.as_ref()], &pm_amm_id);
    let (no_mint, _) = Pubkey::find_program_address(&[b"no_mint", market.as_ref()], &pm_amm_id);
    let (vault, _) = Pubkey::find_program_address(&[b"vault", market.as_ref()], &pm_amm_id);
    let (yes_metadata, _) = Pubkey::find_program_address(
        &[b"metadata", mpl_id.as_ref(), yes_mint.as_ref()],
        &mpl_id,
    );
    let (no_metadata, _) =
        Pubkey::find_program_address(&[b"metadata", mpl_id.as_ref(), no_mint.as_ref()], &mpl_id);

    // --- Step 1: Verdict create_market (CPI to pm_amm::initialize_market) ---
    let mut data = anchor_discriminator("create_market").to_vec();
    data.extend(enc_u64(market_id));
    data.extend(enc_i64(end_ts));
    data.extend(enc_string("SOL > $200 Dec 8"));
    data.extend(enc_u64(resolver_rent_lamports));

    let create_market_ix = Instruction {
        program_id: verdict_id,
        accounts: vec![
            AccountMeta::new(payer.pubkey(), true),
            AccountMeta::new(resolver, false),
            AccountMeta::new(market, false),
            AccountMeta::new_readonly(collateral_mint, false),
            AccountMeta::new(yes_mint, false),
            AccountMeta::new(no_mint, false),
            AccountMeta::new(vault, false),
            AccountMeta::new(yes_metadata, false),
            AccountMeta::new(no_metadata, false),
            AccountMeta::new_readonly(mpl_id, false),
            AccountMeta::new_readonly(pm_amm_id, false),
            AccountMeta::new_readonly(solana_system_interface::program::ID, false),
            AccountMeta::new_readonly(spl_token_id, false),
            AccountMeta::new_readonly(solana_sdk_ids::sysvar::rent::ID, false),
        ],
        data,
    };
    let create_market_cu = send(&mut svm, &[create_market_ix], &payer, &[]);
    eprintln!("CU used by create_market: {create_market_cu}");

    // Assert pm_market.authority == resolver PDA.
    let market_account = svm.get_account(&market).unwrap();
    let authority_bytes = &market_account.data[8..40]; // discriminator + authority: Pubkey
    assert_eq!(authority_bytes, resolver.as_ref(), "authority must be the resolver PDA");

    // --- Step 2: LP deposits, user swaps (both go straight to pm-AMM) ---
    let lp = Keypair::new();
    svm.airdrop(&lp.pubkey(), 1_000_000_000).unwrap();
    let user = Keypair::new();
    svm.airdrop(&user.pubkey(), 1_000_000_000).unwrap();

    let lp_collateral = create_token_account(&mut svm, &payer, &spl_token_id, &collateral_mint, &lp.pubkey());
    let user_collateral =
        create_token_account(&mut svm, &payer, &spl_token_id, &collateral_mint, &user.pubkey());
    let user_yes = create_token_account(&mut svm, &payer, &spl_token_id, &yes_mint, &user.pubkey());
    let user_no = create_token_account(&mut svm, &payer, &spl_token_id, &no_mint, &user.pubkey());

    mint_to(&mut svm, &payer, &spl_token_id, &collateral_mint, &lp_collateral, &payer, 100_000_000); // 100 USDC
    mint_to(&mut svm, &payer, &spl_token_id, &collateral_mint, &user_collateral, &payer, 10_000_000); // 10 USDC

    let (lp_position, _) =
        Pubkey::find_program_address(&[b"lp", market.as_ref(), lp.pubkey().as_ref()], &pm_amm_id);

    let mut deposit_data = anchor_discriminator("deposit_liquidity").to_vec();
    deposit_data.extend(enc_u64(100_000_000u64));
    let deposit_ix = Instruction {
        program_id: pm_amm_id,
        accounts: vec![
            AccountMeta::new(lp.pubkey(), true),
            AccountMeta::new(market, false),
            AccountMeta::new_readonly(collateral_mint, false),
            AccountMeta::new(vault, false),
            AccountMeta::new(lp_collateral, false),
            AccountMeta::new(lp_position, false),
            AccountMeta::new_readonly(solana_system_interface::program::ID, false),
            AccountMeta::new_readonly(spl_token_id, false),
        ],
        data: deposit_data,
    };
    send(&mut svm, &[deposit_ix], &payer, &[&lp]);

    // SwapDirection::UsdcToYes = variant 0
    let mut swap_data = anchor_discriminator("swap").to_vec();
    swap_data.push(0u8); // UsdcToYes
    swap_data.extend(enc_u64(10_000_000u64)); // 10 USDC in
    swap_data.extend(enc_u64(0u64)); // min_output
    let swap_ix = Instruction {
        program_id: pm_amm_id,
        accounts: vec![
            AccountMeta::new(user.pubkey(), true),
            AccountMeta::new(market, false),
            AccountMeta::new_readonly(collateral_mint, false),
            AccountMeta::new(yes_mint, false),
            AccountMeta::new(no_mint, false),
            AccountMeta::new(vault, false),
            AccountMeta::new(user_collateral, false),
            AccountMeta::new(user_yes, false),
            AccountMeta::new(user_no, false),
            AccountMeta::new_readonly(spl_token_id, false),
        ],
        data: swap_data,
    };
    send(&mut svm, &[swap_ix], &payer, &[&user]);
    assert!(token_balance(&svm, &user_yes) > 0, "swap should have minted YES tokens");

    // --- Step 3: negative tests before expiry ---
    let mut settle_data = anchor_discriminator("settle").to_vec();
    settle_data.extend(enc_u64(market_id));
    settle_data.push(Side::Yes.to_byte());
    let settle_ix = Instruction {
        program_id: verdict_id,
        accounts: vec![
            AccountMeta::new_readonly(resolver, false),
            AccountMeta::new(market, false),
            AccountMeta::new_readonly(pm_amm_id, false),
        ],
        data: settle_data.clone(),
    };
    let early_tx = Transaction::new_signed_with_payer(
        &with_compute_budget(&[settle_ix.clone()]),
        Some(&payer.pubkey()),
        &[&payer],
        svm.latest_blockhash(),
    );
    let early_res = svm.send_transaction(early_tx);
    assert!(early_res.is_err(), "settle before end_ts must fail (MarketNotExpired)");

    // Third party calling pm-AMM resolve_market directly must be Unauthorized.
    let mut resolve_data = anchor_discriminator("resolve_market").to_vec();
    resolve_data.push(Side::Yes.to_byte());
    let unauthorized_ix = Instruction {
        program_id: pm_amm_id,
        accounts: vec![
            AccountMeta::new_readonly(user.pubkey(), true),
            AccountMeta::new(market, false),
        ],
        data: resolve_data,
    };
    let unauthorized_tx = Transaction::new_signed_with_payer(
        &with_compute_budget(&[unauthorized_ix]),
        Some(&payer.pubkey()),
        &[&payer, &user],
        svm.latest_blockhash(),
    );
    let unauthorized_res = svm.send_transaction(unauthorized_tx);
    assert!(unauthorized_res.is_err(), "third-party resolve_market must be Unauthorized");

    // --- Step 4: warp clock past end_ts ---
    let mut clock = svm.get_sysvar::<Clock>();
    clock.unix_timestamp = end_ts + 1;
    svm.set_sysvar::<Clock>(&clock);
    // `settle_ix` was already submitted once above (and recorded on-chain
    // even though it failed with MarketNotExpired) - a fresh blockhash is
    // needed so this resend isn't a byte-identical replay of that message.
    svm.expire_blockhash();

    // --- Step 5: Verdict settle(Yes) (CPI to pm_amm::resolve_market) ---
    let settle_cu = send(&mut svm, &[settle_ix], &payer, &[]);
    eprintln!("CU used by settle: {settle_cu}");
    let market_account = svm.get_account(&market).unwrap();
    // resolved: bool sits right after cum_no_per_share in Market (see state.rs field order).
    // Simplest robust check: re-derive offsets is brittle, so decode minimally instead.
    assert_market_resolved_yes(&market_account.data);

    // --- Step 6: claim_winnings pays the YES holder ---
    let before = token_balance(&svm, &user_collateral);
    let mut claim_data = anchor_discriminator("claim_winnings").to_vec();
    claim_data.extend(enc_u64(0u64)); // amount is unused by the handler
    let claim_ix = Instruction {
        program_id: pm_amm_id,
        accounts: vec![
            AccountMeta::new(user.pubkey(), true),
            AccountMeta::new_readonly(market, false),
            AccountMeta::new_readonly(collateral_mint, false),
            AccountMeta::new(yes_mint, false),
            AccountMeta::new(no_mint, false),
            AccountMeta::new(vault, false),
            AccountMeta::new(user_yes, false),
            AccountMeta::new(user_no, false),
            AccountMeta::new(user_collateral, false),
            AccountMeta::new_readonly(spl_token_id, false),
        ],
        data: claim_data,
    };
    send(&mut svm, &[claim_ix], &payer, &[&user]);
    let after = token_balance(&svm, &user_collateral);
    assert!(after > before, "claim_winnings must pay the YES holder in USDC");
}

/// Decode just enough of the `Market` account to check resolution, without
/// pulling pm_amm's own state module into the test (see module docs).
fn assert_market_resolved_yes(data: &[u8]) {
    // Field order (state.rs): discriminator(8) authority(32) market_id(8)
    // collateral_mint(32) yes_mint(32) no_mint(32) vault(32) start_ts(8)
    // end_ts(8) l_zero(16) reserve_yes(16) reserve_no(16) last_accrual_ts(8)
    // cum_yes_per_share(16) cum_no_per_share(16) total_yes_distributed(8)
    // total_no_distributed(8) total_lp_shares(16) resolved(1) winning_side(1)
    let resolved_offset = 8 + 32 + 8 + 32 + 32 + 32 + 32 + 8 + 8 + 16 + 16 + 16 + 8 + 16 + 16 + 8 + 8 + 16;
    assert_eq!(data[resolved_offset], 1, "market.resolved must be true");
    assert_eq!(data[resolved_offset + 1], 1, "winning_side must be 1 (Yes)");
}
