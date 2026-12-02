//! LiteSVM tests for `submit_price_evidence` / `finalize_price`
//! (docs/04-protocol-spec.md Price path, docs/06-testing.md Price path checklist).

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
    feed_id: [u8; 32],
    comparator: u8,
    threshold: i64,
    threshold_expo: i32,
    max_conf_bps: u16,
) -> Instruction {
    let mut data = anchor_discriminator("create_price_market").to_vec();
    data.extend(enc_i64(end_ts));
    data.extend(enc_string("Will SOL be above $200?"));
    data.extend(feed_id);
    data.push(comparator);
    data.extend(enc_i64(threshold));
    data.extend(enc_i32(threshold_expo));
    data.extend(enc_u16(max_conf_bps));
    data.extend(enc_i64(60)); // max_delay_secs
    data.extend([7u8; 32]); // rules_hash (placeholder)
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

fn submit_evidence_ix(verdict_id: &Pubkey, submitter: &Pubkey, vmarket: &Pubkey, price_update: &Pubkey) -> Instruction {
    Instruction {
        program_id: *verdict_id,
        accounts: vec![
            AccountMeta::new_readonly(*submitter, true),
            AccountMeta::new(*vmarket, false),
            AccountMeta::new_readonly(*price_update, false),
        ],
        data: anchor_discriminator("submit_price_evidence").to_vec(),
    }
}

fn finalize_price_ix(verdict_id: &Pubkey, vmarket: &Pubkey) -> Instruction {
    Instruction {
        program_id: *verdict_id,
        accounts: vec![AccountMeta::new(*vmarket, false)],
        data: anchor_discriminator("finalize_price").to_vec(),
    }
}

/// Field order from state.rs: discriminator(8) market_id(8) pm_market(32)
/// creator(32) resolver_bump(1) kind(1) rules_hash(32) end_ts(8) feed_id(32)
/// comparator(1) threshold(8) threshold_expo(4) max_conf_bps(2) max_delay_secs(8)
/// challenge_window_secs(8) price_challenge_secs(8) commit_secs(8) reveal_secs(8)
/// resolution_timeout_secs(8) min_proposal_bond(8) status(1) escalated(1)
/// evidence_publish_time(8) evidence_price(8) evidence_conf(8) evidence_expo(4)
/// evidence_submitter(32) phase_deadline(8) ... final_outcome at the end.
const STATUS_OFFSET: usize =
    8 + 8 + 32 + 32 + 1 + 1 + 32 + 8 + 32 + 1 + 8 + 4 + 2 + 8 + 8 + 8 + 8 + 8 + 8 + 8;
const PHASE_DEADLINE_OFFSET: usize = STATUS_OFFSET + 1 + 1 + 8 + 8 + 8 + 4 + 32;
const FINAL_OUTCOME_OFFSET: usize = {
    // proposer(32) proposed_outcome(1) proposal_bond(8) disputer(32) dispute_bond(8)
    // yes_votes(2) no_votes(2) commits(2) reveals(2) final_outcome(1)
    PHASE_DEADLINE_OFFSET + 8 + 32 + 1 + 8 + 32 + 8 + 2 + 2 + 2 + 2
};

#[allow(dead_code)] // `config` isn't read back by these tests, kept for parity with Setup's constructor
struct Setup {
    svm: litesvm::LiteSVM,
    verdict_id: Pubkey,
    creator: Keypair,
    config: Pubkey,
    pdas: MarketPdas,
    end_ts: i64,
}

fn setup_price_market(comparator: u8, threshold: i64, threshold_expo: i32, max_conf_bps: u16) -> Setup {
    setup_price_market_with_feed(SOL_USD_FEED_ID, comparator, threshold, threshold_expo, max_conf_bps)
}

/// Same as `setup_price_market`, but for an arbitrary feed - the program
/// never hardcodes a feed id (it's a caller-supplied 32 bytes, checked only
/// for equality against the Pyth update's own `feed_id`), so any feed that
/// has a PriceUpdateV2 account works identically. See `btc_usd_market_settles`.
fn setup_price_market_with_feed(
    feed_id: [u8; 32],
    comparator: u8,
    threshold: i64,
    threshold_expo: i32,
    max_conf_bps: u16,
) -> Setup {
    let (mut svm, progs) = setup_svm();
    let creator = new_funded_keypair(&mut svm, 10_000_000_000);
    let cfg = setup_config(&mut svm, &progs.verdict_id, &progs.spl_token_id, &creator, 3, 2000);

    let market_id = 9_000_000_000u64;
    let pdas = derive_market_pdas(&progs.verdict_id, &progs.pm_amm_id, &progs.mpl_id, market_id);

    let now = svm.get_sysvar::<Clock>().unix_timestamp;
    let end_ts = now + 301;
    let ix = create_price_market_ix(
        &progs.verdict_id,
        &creator.pubkey(),
        &cfg.config,
        &pdas,
        &cfg.bond_mint,
        &progs.mpl_id,
        &progs.pm_amm_id,
        &progs.spl_token_id,
        end_ts,
        feed_id,
        comparator,
        threshold,
        threshold_expo,
        max_conf_bps,
    );
    send(&mut svm, &[ix], &creator, &[]);

    Setup {
        svm,
        verdict_id: progs.verdict_id,
        creator,
        config: cfg.config,
        pdas,
        end_ts,
    }
}

fn warp_past_end_ts(svm: &mut litesvm::LiteSVM, end_ts: i64) {
    let mut clock = svm.get_sysvar::<Clock>();
    clock.unix_timestamp = end_ts + 1;
    svm.set_sysvar::<Clock>(&clock);
}

#[test]
fn submit_price_evidence_rejects_before_expiry() {
    let mut s = setup_price_market(0, 20_000_000_000, -8, 50); // Gt, $200 at expo -8

    let price_update = Keypair::new().pubkey();
    set_fake_price_update(&mut s.svm, &price_update, SOL_USD_FEED_ID, 21_000_000_000, 1_000_000, -8, s.end_ts);

    let ix = submit_evidence_ix(&s.verdict_id, &s.creator.pubkey(), &s.pdas.vmarket, &price_update);
    send_expect_err(&mut s.svm, &[ix], &s.creator, &[]);
}

#[test]
fn submit_price_evidence_rejects_feed_mismatch() {
    let mut s = setup_price_market(0, 20_000_000_000, -8, 50);
    warp_past_end_ts(&mut s.svm, s.end_ts);

    let price_update = Keypair::new().pubkey();
    let wrong_feed = [1u8; 32];
    set_fake_price_update(&mut s.svm, &price_update, wrong_feed, 21_000_000_000, 1_000_000, -8, s.end_ts);

    let ix = submit_evidence_ix(&s.verdict_id, &s.creator.pubkey(), &s.pdas.vmarket, &price_update);
    send_expect_err(&mut s.svm, &[ix], &s.creator, &[]);
}

#[test]
fn submit_price_evidence_rejects_publish_time_too_early() {
    let mut s = setup_price_market(0, 20_000_000_000, -8, 50);
    warp_past_end_ts(&mut s.svm, s.end_ts);

    let price_update = Keypair::new().pubkey();
    // publish_time before end_ts is out of range (must be in [end_ts, end_ts + max_delay_secs]).
    set_fake_price_update(&mut s.svm, &price_update, SOL_USD_FEED_ID, 21_000_000_000, 1_000_000, -8, s.end_ts - 1);

    let ix = submit_evidence_ix(&s.verdict_id, &s.creator.pubkey(), &s.pdas.vmarket, &price_update);
    send_expect_err(&mut s.svm, &[ix], &s.creator, &[]);
}

#[test]
fn submit_price_evidence_rejects_publish_time_too_late() {
    let mut s = setup_price_market(0, 20_000_000_000, -8, 50);
    warp_past_end_ts(&mut s.svm, s.end_ts);

    let price_update = Keypair::new().pubkey();
    // max_delay_secs is 60 in create_price_market_ix.
    set_fake_price_update(&mut s.svm, &price_update, SOL_USD_FEED_ID, 21_000_000_000, 1_000_000, -8, s.end_ts + 61);

    let ix = submit_evidence_ix(&s.verdict_id, &s.creator.pubkey(), &s.pdas.vmarket, &price_update);
    send_expect_err(&mut s.svm, &[ix], &s.creator, &[]);
}

#[test]
fn submit_price_evidence_rejects_wide_confidence() {
    let mut s = setup_price_market(0, 20_000_000_000, -8, 50); // max_conf_bps = 50 (0.5%)
    warp_past_end_ts(&mut s.svm, s.end_ts);

    let price_update = Keypair::new().pubkey();
    // conf is 10% of price, far wider than the 0.5% allowed.
    set_fake_price_update(&mut s.svm, &price_update, SOL_USD_FEED_ID, 20_000_000_000, 2_000_000_000, -8, s.end_ts);

    let ix = submit_evidence_ix(&s.verdict_id, &s.creator.pubkey(), &s.pdas.vmarket, &price_update);
    send_expect_err(&mut s.svm, &[ix], &s.creator, &[]);
}

#[test]
fn submit_price_evidence_records_first_evidence() {
    let mut s = setup_price_market(0, 20_000_000_000, -8, 50);
    warp_past_end_ts(&mut s.svm, s.end_ts);

    let price_update = Keypair::new().pubkey();
    set_fake_price_update(&mut s.svm, &price_update, SOL_USD_FEED_ID, 21_000_000_000, 1_000_000, -8, s.end_ts);

    let ix = submit_evidence_ix(&s.verdict_id, &s.creator.pubkey(), &s.pdas.vmarket, &price_update);
    send(&mut s.svm, &[ix], &s.creator, &[]);

    let data = s.svm.get_account(&s.pdas.vmarket).unwrap().data;
    assert_eq!(data[STATUS_OFFSET], 1, "status must be PriceProposed");
}

#[test]
fn submit_price_evidence_later_evidence_is_rejected() {
    let mut s = setup_price_market(0, 20_000_000_000, -8, 50);
    warp_past_end_ts(&mut s.svm, s.end_ts);

    let first = Keypair::new().pubkey();
    set_fake_price_update(&mut s.svm, &first, SOL_USD_FEED_ID, 21_000_000_000, 1_000_000, -8, s.end_ts + 10);
    send(&mut s.svm, &[submit_evidence_ix(&s.verdict_id, &s.creator.pubkey(), &s.pdas.vmarket, &first)], &s.creator, &[]);

    let later = Keypair::new().pubkey();
    set_fake_price_update(&mut s.svm, &later, SOL_USD_FEED_ID, 22_000_000_000, 1_000_000, -8, s.end_ts + 20);
    s.svm.expire_blockhash();
    let ix = submit_evidence_ix(&s.verdict_id, &s.creator.pubkey(), &s.pdas.vmarket, &later);
    send_expect_err(&mut s.svm, &[ix], &s.creator, &[]);
}

#[test]
fn submit_price_evidence_earlier_evidence_replaces() {
    let mut s = setup_price_market(0, 20_000_000_000, -8, 50);
    warp_past_end_ts(&mut s.svm, s.end_ts);

    let later = Keypair::new().pubkey();
    set_fake_price_update(&mut s.svm, &later, SOL_USD_FEED_ID, 22_000_000_000, 1_000_000, -8, s.end_ts + 20);
    send(&mut s.svm, &[submit_evidence_ix(&s.verdict_id, &s.creator.pubkey(), &s.pdas.vmarket, &later)], &s.creator, &[]);

    let earlier = Keypair::new().pubkey();
    set_fake_price_update(&mut s.svm, &earlier, SOL_USD_FEED_ID, 21_000_000_000, 1_000_000, -8, s.end_ts + 10);
    s.svm.expire_blockhash();
    send(&mut s.svm, &[submit_evidence_ix(&s.verdict_id, &s.creator.pubkey(), &s.pdas.vmarket, &earlier)], &s.creator, &[]);

    let evidence_publish_time_offset = STATUS_OFFSET + 1 + 1; // status(1) escalated(1)
    let price_offset = evidence_publish_time_offset + 8;
    let data = s.svm.get_account(&s.pdas.vmarket).unwrap().data;
    let price = i64::from_le_bytes(data[price_offset..price_offset + 8].try_into().unwrap());
    assert_eq!(price, 21_000_000_000, "earlier evidence must replace the later one");
}

#[test]
fn finalize_price_rejects_before_window_closes() {
    let mut s = setup_price_market(0, 20_000_000_000, -8, 50);
    warp_past_end_ts(&mut s.svm, s.end_ts);

    let price_update = Keypair::new().pubkey();
    set_fake_price_update(&mut s.svm, &price_update, SOL_USD_FEED_ID, 21_000_000_000, 1_000_000, -8, s.end_ts);
    send(&mut s.svm, &[submit_evidence_ix(&s.verdict_id, &s.creator.pubkey(), &s.pdas.vmarket, &price_update)], &s.creator, &[]);

    let ix = finalize_price_ix(&s.verdict_id, &s.pdas.vmarket);
    send_expect_err(&mut s.svm, &[ix], &s.creator, &[]);
}

fn finalize_and_get_outcome(s: &mut Setup, price: i64, conf: u64, expo: i32) -> u8 {
    finalize_and_get_outcome_with_feed(s, SOL_USD_FEED_ID, price, conf, expo)
}

fn finalize_and_get_outcome_with_feed(s: &mut Setup, feed_id: [u8; 32], price: i64, conf: u64, expo: i32) -> u8 {
    let price_update = Keypair::new().pubkey();
    set_fake_price_update(&mut s.svm, &price_update, feed_id, price, conf, expo, s.end_ts);
    send(&mut s.svm, &[submit_evidence_ix(&s.verdict_id, &s.creator.pubkey(), &s.pdas.vmarket, &price_update)], &s.creator, &[]);

    // price_challenge_secs = 60 (setup_config demo value).
    let mut clock = s.svm.get_sysvar::<Clock>();
    clock.unix_timestamp = s.end_ts + 61;
    s.svm.set_sysvar::<Clock>(&clock);
    s.svm.expire_blockhash();

    send(&mut s.svm, &[finalize_price_ix(&s.verdict_id, &s.pdas.vmarket)], &s.creator, &[]);

    let data = s.svm.get_account(&s.pdas.vmarket).unwrap().data;
    assert_eq!(data[STATUS_OFFSET], 5, "status must be Finalized");
    data[FINAL_OUTCOME_OFFSET]
}

#[test]
fn finalize_price_gt_above_threshold_is_yes() {
    let mut s = setup_price_market(0, 20_000_000_000, -8, 50); // Gt $200
    warp_past_end_ts(&mut s.svm, s.end_ts);
    let outcome = finalize_and_get_outcome(&mut s, 21_000_000_000, 1_000_000, -8); // $210
    assert_eq!(outcome, 0, "outcome must be Yes");
}

#[test]
fn finalize_price_gt_equal_threshold_is_no() {
    let mut s = setup_price_market(0, 20_000_000_000, -8, 50); // Gt $200
    warp_past_end_ts(&mut s.svm, s.end_ts);
    let outcome = finalize_and_get_outcome(&mut s, 20_000_000_000, 1_000_000, -8); // exactly $200
    assert_eq!(outcome, 1, "Gt ties resolve to No");
}

#[test]
fn finalize_price_gte_equal_threshold_is_yes() {
    let mut s = setup_price_market(1, 20_000_000_000, -8, 50); // Gte $200
    warp_past_end_ts(&mut s.svm, s.end_ts);
    let outcome = finalize_and_get_outcome(&mut s, 20_000_000_000, 1_000_000, -8);
    assert_eq!(outcome, 0, "Gte ties resolve to Yes");
}

#[test]
fn finalize_price_rescales_differing_exponents() {
    // Threshold is $200.00 at expo -2 (20000); feed reports price at expo -8.
    let mut s = setup_price_market(0, 20_000, -2, 50); // Gt $200.00 at expo -2
    warp_past_end_ts(&mut s.svm, s.end_ts);
    // $210.00 at expo -8 = 21_000_000_000.
    let outcome = finalize_and_get_outcome(&mut s, 21_000_000_000, 1_000_000, -8);
    assert_eq!(outcome, 0, "rescaled $210 > $200 threshold must be Yes");
}

/// docs/05-build-plan.md P1 "Second price feed (BTC/USD)". `feed_id` is an
/// arbitrary 32 bytes the market creator supplies and the program only ever
/// checks for equality against the submitted Pyth update's own feed_id
/// (price_path.rs `submit_price_evidence`) - nothing on-chain hardcodes
/// SOL/USD. This proves it: same program, same instructions, a market
/// created against BTC/USD settles exactly like a SOL/USD one does.
#[test]
fn btc_usd_market_settles() {
    let mut s = setup_price_market_with_feed(BTC_USD_FEED_ID, 0, 6_000_000_000_000, -8, 50); // Gt $60,000
    warp_past_end_ts(&mut s.svm, s.end_ts);
    // $65,000.00 at expo -8 = 6_500_000_000_000.
    let outcome = finalize_and_get_outcome_with_feed(&mut s, BTC_USD_FEED_ID, 6_500_000_000_000, 1_000_000, -8);
    assert_eq!(outcome, 0, "BTC/USD market above its threshold must settle Yes");
}
