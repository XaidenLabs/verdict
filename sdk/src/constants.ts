import { PublicKey } from "@solana/web3.js";

/**
 * Verified against pm-AMM source at commit 3faa955 (Mattdgn/pm-amm).
 * See docs/02-pm-amm-integration.md in the repo root.
 */
export const PM_AMM_PROGRAM_ID = new PublicKey(
  "8V872cTKfH1gC5zBvQhrQN2DXSmRNokPPjPsBE46MZNj",
);

export const MOCK_USDC_MINT_DEVNET = new PublicKey(
  "8m8VRDdvuxE4MQZBX8RqKMpuwqBYTQiME7n85Mw73j6A",
);

export const MPL_TOKEN_METADATA_PROGRAM_ID = new PublicKey(
  "metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s",
);

export const SPL_TOKEN_PROGRAM_ID = new PublicKey(
  "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
);

export const SPL_ASSOCIATED_TOKEN_PROGRAM_ID = new PublicKey(
  "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL",
);

/**
 * Pyth Core receiver (confirmed 2026-12-02 against pyth-crosschain source +
 * docs.pyth.network/pro/contract-addresses, see docs/06-testing.md).
 */
export const PYTH_RECEIVER_PROGRAM_ID = new PublicKey(
  "rec5EKMGg6MxZYaMdyBfgwp4d5rB9T1VQH5pJv5LtFJ",
);

/** SOL/USD (confirmed 2026-12-02 against Pyth's symbols API, see docs/07). */
export const SOL_USD_FEED_ID = Buffer.from(
  "ef0d8b6fda2ceba41da15d4095d1da392a0d2f8ed0c6c7bc0f4cfac8c280b56d",
  "hex",
);

/**
 * BTC/USD (confirmed 2026-12-02 against Hermes's price-feeds API -
 * https://hermes.pyth.network/v2/price_feeds?query=BTC/USD&asset_type=crypto,
 * the entry whose `attributes.symbol` is exactly "Crypto.BTC/USD", not one of
 * the wrapped/derivative variants (WBTC, CBBTC, LBTC, TBTC, ZBTC, UBTC, XBTC)
 * the same query also returns).
 */
export const BTC_USD_FEED_ID = Buffer.from(
  "e62df6c8b4a85fe1a67db44dc12de5db330f7ac66b72dc658afedf0f4a415b43",
  "hex",
);

/**
 * The deployed Verdict program (see CLAUDE.md Status: this matches
 * target/deploy/verdict-keypair.json and the program's own `declare_id!`).
 * Override via the `Verdict` constructor if you're pointed at a different
 * deployment (e.g. your own devnet redeploy).
 */
export const VERDICT_PROGRAM_ID = new PublicKey(
  "7V8txr6QSyTcLnan1Mz3YSNgAn84NPg8sZfssTYoZjZJ",
);

/**
 * Verdict's id namespace inside pm-AMM's global `market_id` space
 * (docs/03-architecture.md `Config.id_offset`). pm-AMM ids are global, so
 * Verdict always allocates from this high range and retries on collision.
 */
export const MARKET_ID_OFFSET = 9_000_000_000n;

// Seeds — must match programs/verdict/src/constants.rs and pm-AMM's state.rs exactly.
export const SEED_RESOLVER = Buffer.from("resolver");
export const SEED_VMARKET = Buffer.from("vmarket");
export const SEED_CONFIG = Buffer.from("config");
export const SEED_BONDS = Buffer.from("bonds");
export const SEED_STAKES = Buffer.from("stakes");
export const SEED_JUROR = Buffer.from("juror");
export const SEED_VOTE = Buffer.from("vote");

export const PM_AMM_SEED_MARKET = Buffer.from("market");
export const PM_AMM_SEED_YES_MINT = Buffer.from("yes_mint");
export const PM_AMM_SEED_NO_MINT = Buffer.from("no_mint");
export const PM_AMM_SEED_VAULT = Buffer.from("vault");
export const PM_AMM_SEED_LP = Buffer.from("lp");

export const MPL_SEED_METADATA = Buffer.from("metadata");
