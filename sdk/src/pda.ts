import { Buffer } from "buffer";
import { PublicKey } from "@solana/web3.js";
import {
  MPL_SEED_METADATA,
  MPL_TOKEN_METADATA_PROGRAM_ID,
  PM_AMM_PROGRAM_ID,
  PM_AMM_SEED_LP,
  PM_AMM_SEED_MARKET,
  PM_AMM_SEED_NO_MINT,
  PM_AMM_SEED_VAULT,
  PM_AMM_SEED_YES_MINT,
  SEED_BONDS,
  SEED_CONFIG,
  SEED_JUROR,
  SEED_RESOLVER,
  SEED_STAKES,
  SEED_VMARKET,
  SEED_VOTE,
  SPL_ASSOCIATED_TOKEN_PROGRAM_ID,
  SPL_TOKEN_PROGRAM_ID,
} from "./constants.js";

function u64le(value: bigint): Buffer {
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64LE(value);
  return buf;
}

/** Every PDA Verdict and pm-AMM use, derived the same way the Rust programs do. */
export const pda = {
  /** Verdict's resolver PDA: the pm-AMM market authority. `[b"resolver", market_id]`. */
  resolver(marketId: bigint, verdictProgramId: PublicKey) {
    return PublicKey.findProgramAddressSync(
      [SEED_RESOLVER, u64le(marketId)],
      verdictProgramId,
    );
  },

  /** Verdict's own market state. `[b"vmarket", market_id]`. */
  vmarket(marketId: bigint, verdictProgramId: PublicKey) {
    return PublicKey.findProgramAddressSync(
      [SEED_VMARKET, u64le(marketId)],
      verdictProgramId,
    );
  },

  config(verdictProgramId: PublicKey) {
    return PublicKey.findProgramAddressSync([SEED_CONFIG], verdictProgramId);
  },

  /** Authority (not a data account) for the bond vault ATA. `[b"bonds"]`. */
  bondsAuthority(verdictProgramId: PublicKey) {
    return PublicKey.findProgramAddressSync([SEED_BONDS], verdictProgramId);
  },

  /** Authority (not a data account) for the stake vault ATA. `[b"stakes"]`. */
  stakesAuthority(verdictProgramId: PublicKey) {
    return PublicKey.findProgramAddressSync([SEED_STAKES], verdictProgramId);
  },

  /**
   * Associated Token Account address for `owner`/`mint` - used for the bond
   * and stake vaults (owned by the PDAs above) and for every user's own
   * bond/stake/reward token account.
   */
  associatedTokenAccount(owner: PublicKey, mint: PublicKey) {
    return PublicKey.findProgramAddressSync(
      [owner.toBuffer(), SPL_TOKEN_PROGRAM_ID.toBuffer(), mint.toBuffer()],
      SPL_ASSOCIATED_TOKEN_PROGRAM_ID,
    )[0];
  },

  juror(authority: PublicKey, verdictProgramId: PublicKey) {
    return PublicKey.findProgramAddressSync(
      [SEED_JUROR, authority.toBuffer()],
      verdictProgramId,
    );
  },

  vote(vmarket: PublicKey, juror: PublicKey, verdictProgramId: PublicKey) {
    return PublicKey.findProgramAddressSync(
      [SEED_VOTE, vmarket.toBuffer(), juror.toBuffer()],
      verdictProgramId,
    );
  },

  /** pm-AMM's Market PDA. `[b"market", market_id]`. */
  pmMarket(marketId: bigint, pmAmmProgramId: PublicKey = PM_AMM_PROGRAM_ID) {
    return PublicKey.findProgramAddressSync(
      [PM_AMM_SEED_MARKET, u64le(marketId)],
      pmAmmProgramId,
    );
  },

  yesMint(pmMarket: PublicKey, pmAmmProgramId: PublicKey = PM_AMM_PROGRAM_ID) {
    return PublicKey.findProgramAddressSync(
      [PM_AMM_SEED_YES_MINT, pmMarket.toBuffer()],
      pmAmmProgramId,
    );
  },

  noMint(pmMarket: PublicKey, pmAmmProgramId: PublicKey = PM_AMM_PROGRAM_ID) {
    return PublicKey.findProgramAddressSync(
      [PM_AMM_SEED_NO_MINT, pmMarket.toBuffer()],
      pmAmmProgramId,
    );
  },

  vault(pmMarket: PublicKey, pmAmmProgramId: PublicKey = PM_AMM_PROGRAM_ID) {
    return PublicKey.findProgramAddressSync(
      [PM_AMM_SEED_VAULT, pmMarket.toBuffer()],
      pmAmmProgramId,
    );
  },

  /**
   * pm-AMM's pooled-swap reserve accounts (see docs/09 D16/D17 - added to the
   * live devnet program after this repo's pinned pm-AMM commit).
   */
  poolYes(pmMarket: PublicKey, pmAmmProgramId: PublicKey = PM_AMM_PROGRAM_ID) {
    return PublicKey.findProgramAddressSync(
      [Buffer.from("pool_yes"), pmMarket.toBuffer()],
      pmAmmProgramId,
    );
  },

  poolNo(pmMarket: PublicKey, pmAmmProgramId: PublicKey = PM_AMM_PROGRAM_ID) {
    return PublicKey.findProgramAddressSync(
      [Buffer.from("pool_no"), pmMarket.toBuffer()],
      pmAmmProgramId,
    );
  },

  lpPosition(
    pmMarket: PublicKey,
    owner: PublicKey,
    pmAmmProgramId: PublicKey = PM_AMM_PROGRAM_ID,
  ) {
    return PublicKey.findProgramAddressSync(
      [PM_AMM_SEED_LP, pmMarket.toBuffer(), owner.toBuffer()],
      pmAmmProgramId,
    );
  },

  /** Metaplex metadata account for a YES/NO mint. `[b"metadata", mpl_id, mint]`. */
  metadata(mint: PublicKey, mplProgramId: PublicKey = MPL_TOKEN_METADATA_PROGRAM_ID) {
    return PublicKey.findProgramAddressSync(
      [MPL_SEED_METADATA, mplProgramId.toBuffer(), mint.toBuffer()],
      mplProgramId,
    );
  },
};
