import { Buffer } from "buffer";
import {
  PublicKey,
  SystemProgram,
  SYSVAR_RENT_PUBKEY,
  TransactionInstruction,
  type AccountMeta,
} from "@solana/web3.js";
import {
  discriminator,
  encBool,
  encBytes32,
  encI32,
  encI64,
  encString,
  encU16,
  encU64,
} from "./borsh.js";
import {
  MPL_TOKEN_METADATA_PROGRAM_ID,
  PM_AMM_PROGRAM_ID,
  SPL_ASSOCIATED_TOKEN_PROGRAM_ID,
  SPL_TOKEN_PROGRAM_ID,
  VERDICT_PROGRAM_ID,
} from "./constants.js";
import { pda } from "./pda.js";
import type { Comparator, Outcome } from "./accounts.js";
export type { Comparator, Outcome } from "./accounts.js";

/**
 * Real `TransactionInstruction` builders for every on-chain instruction,
 * one per `#[derive(Accounts)]` struct in `programs/verdict/src/instructions/`.
 * Account order and mutability/signer flags below are copied verbatim from
 * that Rust source - this file has no IDL behind it, so getting that order
 * wrong silently builds a broken instruction rather than failing to compile.
 */

function comparatorByte(c: Comparator): number {
  return { gt: 0, gte: 1, lt: 2, lte: 3 }[c];
}
function outcomeByte(o: Outcome): number {
  return o === "yes" ? 0 : 1;
}

function meta(pubkey: PublicKey, isSigner: boolean, isWritable: boolean): AccountMeta {
  return { pubkey, isSigner, isWritable };
}

// ---------------------------------------------------------------------------
// initialize_config
// ---------------------------------------------------------------------------

export interface InitializeConfigArgs {
  minProposalBond: bigint;
  challengeWindowSecs: bigint;
  priceChallengeSecs: bigint;
  commitSecs: bigint;
  revealSecs: bigint;
  minJurorStake: bigint;
  juryQuorum: number;
  slashBps: number;
  resolutionTimeoutSecs: bigint;
  idOffset: bigint;
  allowlistJurors: boolean;
}

export function initializeConfigIx(
  admin: PublicKey,
  bondMint: PublicKey,
  args: InitializeConfigArgs,
  programId: PublicKey = VERDICT_PROGRAM_ID,
): TransactionInstruction {
  const [config] = pda.config(programId);
  const [bondsAuthority] = pda.bondsAuthority(programId);
  const [stakesAuthority] = pda.stakesAuthority(programId);
  const bondVault = pda.associatedTokenAccount(bondsAuthority, bondMint);
  const stakeVault = pda.associatedTokenAccount(stakesAuthority, bondMint);

  const data = Buffer.concat([
    discriminator("initialize_config"),
    encU64(args.minProposalBond),
    encI64(args.challengeWindowSecs),
    encI64(args.priceChallengeSecs),
    encI64(args.commitSecs),
    encI64(args.revealSecs),
    encU64(args.minJurorStake),
    Buffer.from([args.juryQuorum]),
    encU16(args.slashBps),
    encI64(args.resolutionTimeoutSecs),
    encU64(args.idOffset),
    encBool(args.allowlistJurors),
  ]);

  return new TransactionInstruction({
    programId,
    data,
    keys: [
      meta(admin, true, true),
      meta(config, false, true),
      meta(bondMint, false, false),
      meta(bondsAuthority, false, false),
      meta(bondVault, false, true),
      meta(stakesAuthority, false, false),
      meta(stakeVault, false, true),
      meta(SPL_TOKEN_PROGRAM_ID, false, false),
      meta(SPL_ASSOCIATED_TOKEN_PROGRAM_ID, false, false),
      meta(SystemProgram.programId, false, false),
    ],
  });
}

// ---------------------------------------------------------------------------
// create_price_market / create_optimistic_market
// ---------------------------------------------------------------------------

interface CreateVerdictMarketCommon {
  creator: PublicKey;
  marketId: bigint;
  market: PublicKey;
  collateralMint: PublicKey;
  yesMint: PublicKey;
  noMint: PublicKey;
  vault: PublicKey;
  /** pm-AMM's pooled-swap reserves - see docs/09 D16/D17. */
  poolYes: PublicKey;
  poolNo: PublicKey;
  yesMetadata: PublicKey;
  noMetadata: PublicKey;
}

function createVerdictMarketKeys(
  args: CreateVerdictMarketCommon,
  programId: PublicKey,
): AccountMeta[] {
  const [config] = pda.config(programId);
  const [vmarket] = pda.vmarket(args.marketId, programId);
  const [resolver] = pda.resolver(args.marketId, programId);

  return [
    meta(args.creator, true, true),
    meta(config, false, true),
    meta(vmarket, false, true),
    meta(resolver, false, true),
    meta(args.market, false, true),
    meta(args.collateralMint, false, false),
    meta(args.yesMint, false, true),
    meta(args.noMint, false, true),
    meta(args.vault, false, true),
    meta(args.poolYes, false, true),
    meta(args.poolNo, false, true),
    meta(args.yesMetadata, false, true),
    meta(args.noMetadata, false, true),
    meta(MPL_TOKEN_METADATA_PROGRAM_ID, false, false),
    meta(PM_AMM_PROGRAM_ID, false, false),
    meta(SystemProgram.programId, false, false),
    meta(SPL_TOKEN_PROGRAM_ID, false, false),
    meta(SYSVAR_RENT_PUBKEY, false, false),
  ];
}

export interface CreatePriceMarketArgs extends CreateVerdictMarketCommon {
  endTs: bigint;
  name: string;
  feedId: Buffer;
  comparator: Comparator;
  threshold: bigint;
  thresholdExpo: number;
  maxConfBps: number;
  maxDelaySecs: bigint;
  rulesHash: Buffer;
  resolverRentLamports: bigint;
  /** Passed straight through to pm-AMM's `initialize_market` (bps, 5000 = 50/50). */
  initialPriceBps: number;
}

export function createPriceMarketIx(
  args: CreatePriceMarketArgs,
  programId: PublicKey = VERDICT_PROGRAM_ID,
): TransactionInstruction {
  const data = Buffer.concat([
    discriminator("create_price_market"),
    encI64(args.endTs),
    encString(args.name),
    encBytes32(args.feedId),
    Buffer.from([comparatorByte(args.comparator)]),
    encI64(args.threshold),
    encI32(args.thresholdExpo),
    encU16(args.maxConfBps),
    encI64(args.maxDelaySecs),
    encBytes32(args.rulesHash),
    encU64(args.resolverRentLamports),
    encU16(args.initialPriceBps),
  ]);

  return new TransactionInstruction({
    programId,
    data,
    keys: createVerdictMarketKeys(args, programId),
  });
}

export interface CreateOptimisticMarketArgs extends CreateVerdictMarketCommon {
  endTs: bigint;
  name: string;
  rulesHash: Buffer;
  resolverRentLamports: bigint;
  /** Passed straight through to pm-AMM's `initialize_market` (bps, 5000 = 50/50). */
  initialPriceBps: number;
}

export function createOptimisticMarketIx(
  args: CreateOptimisticMarketArgs,
  programId: PublicKey = VERDICT_PROGRAM_ID,
): TransactionInstruction {
  const data = Buffer.concat([
    discriminator("create_optimistic_market"),
    encI64(args.endTs),
    encString(args.name),
    encBytes32(args.rulesHash),
    encU64(args.resolverRentLamports),
    encU16(args.initialPriceBps),
  ]);

  return new TransactionInstruction({
    programId,
    data,
    keys: createVerdictMarketKeys(args, programId),
  });
}

// ---------------------------------------------------------------------------
// price path
// ---------------------------------------------------------------------------

export function submitPriceEvidenceIx(
  submitter: PublicKey,
  marketId: bigint,
  priceUpdate: PublicKey,
  programId: PublicKey = VERDICT_PROGRAM_ID,
): TransactionInstruction {
  const [vmarket] = pda.vmarket(marketId, programId);
  return new TransactionInstruction({
    programId,
    data: discriminator("submit_price_evidence"),
    keys: [
      meta(submitter, true, false),
      meta(vmarket, false, true),
      meta(priceUpdate, false, false),
    ],
  });
}

export function finalizePriceIx(
  marketId: bigint,
  programId: PublicKey = VERDICT_PROGRAM_ID,
): TransactionInstruction {
  const [vmarket] = pda.vmarket(marketId, programId);
  return new TransactionInstruction({
    programId,
    data: discriminator("finalize_price"),
    keys: [meta(vmarket, false, true)],
  });
}

export function escalateStaleIx(
  marketId: bigint,
  programId: PublicKey = VERDICT_PROGRAM_ID,
): TransactionInstruction {
  const [vmarket] = pda.vmarket(marketId, programId);
  return new TransactionInstruction({
    programId,
    data: discriminator("escalate_stale"),
    keys: [meta(vmarket, false, true)],
  });
}

// ---------------------------------------------------------------------------
// optimistic path
// ---------------------------------------------------------------------------

export function proposeOutcomeIx(
  proposer: PublicKey,
  marketId: bigint,
  outcome: Outcome,
  bondMint: PublicKey,
  programId: PublicKey = VERDICT_PROGRAM_ID,
): TransactionInstruction {
  const [config] = pda.config(programId);
  const [vmarket] = pda.vmarket(marketId, programId);
  const [bondsAuthority] = pda.bondsAuthority(programId);
  const proposerBondAccount = pda.associatedTokenAccount(proposer, bondMint);
  const bondVault = pda.associatedTokenAccount(bondsAuthority, bondMint);

  return new TransactionInstruction({
    programId,
    data: Buffer.concat([discriminator("propose_outcome"), Buffer.from([outcomeByte(outcome)])]),
    keys: [
      meta(proposer, true, true),
      meta(config, false, false),
      meta(vmarket, false, true),
      meta(proposerBondAccount, false, true),
      meta(bondsAuthority, false, false),
      meta(bondVault, false, true),
      meta(SPL_TOKEN_PROGRAM_ID, false, false),
    ],
  });
}

export function disputeIx(
  disputer: PublicKey,
  marketId: bigint,
  bondMint: PublicKey,
  programId: PublicKey = VERDICT_PROGRAM_ID,
): TransactionInstruction {
  const [config] = pda.config(programId);
  const [vmarket] = pda.vmarket(marketId, programId);
  const [bondsAuthority] = pda.bondsAuthority(programId);
  const disputerBondAccount = pda.associatedTokenAccount(disputer, bondMint);
  const bondVault = pda.associatedTokenAccount(bondsAuthority, bondMint);

  return new TransactionInstruction({
    programId,
    data: discriminator("dispute"),
    keys: [
      meta(disputer, true, true),
      meta(config, false, false),
      meta(vmarket, false, true),
      meta(disputerBondAccount, false, true),
      meta(bondsAuthority, false, false),
      meta(bondVault, false, true),
      meta(SPL_TOKEN_PROGRAM_ID, false, false),
    ],
  });
}

export function finalizeUndisputedIx(
  marketId: bigint,
  proposer: PublicKey,
  bondMint: PublicKey,
  programId: PublicKey = VERDICT_PROGRAM_ID,
): TransactionInstruction {
  const [config] = pda.config(programId);
  const [vmarket] = pda.vmarket(marketId, programId);
  const [bondsAuthority] = pda.bondsAuthority(programId);
  const bondVault = pda.associatedTokenAccount(bondsAuthority, bondMint);
  const proposerBondAccount = pda.associatedTokenAccount(proposer, bondMint);

  return new TransactionInstruction({
    programId,
    data: discriminator("finalize_undisputed"),
    keys: [
      meta(config, false, false),
      meta(vmarket, false, true),
      meta(bondsAuthority, false, false),
      meta(bondVault, false, true),
      meta(proposerBondAccount, false, true),
      meta(SPL_TOKEN_PROGRAM_ID, false, false),
    ],
  });
}

// ---------------------------------------------------------------------------
// execute_settlement
// ---------------------------------------------------------------------------

export function executeSettlementIx(
  marketId: bigint,
  pmMarket: PublicKey,
  programId: PublicKey = VERDICT_PROGRAM_ID,
): TransactionInstruction {
  const [vmarket] = pda.vmarket(marketId, programId);
  const [resolver] = pda.resolver(marketId, programId);

  return new TransactionInstruction({
    programId,
    data: discriminator("execute_settlement"),
    keys: [
      meta(vmarket, false, true),
      meta(resolver, false, false),
      meta(pmMarket, false, true),
      meta(PM_AMM_PROGRAM_ID, false, false),
    ],
  });
}

// ---------------------------------------------------------------------------
// jury
// ---------------------------------------------------------------------------

export function registerJurorIx(
  authority: PublicKey,
  stake: bigint,
  bondMint: PublicKey,
  programId: PublicKey = VERDICT_PROGRAM_ID,
): TransactionInstruction {
  const [config] = pda.config(programId);
  const [juror] = pda.juror(authority, programId);
  const [stakesAuthority] = pda.stakesAuthority(programId);
  const authorityBondAccount = pda.associatedTokenAccount(authority, bondMint);
  const stakeVault = pda.associatedTokenAccount(stakesAuthority, bondMint);

  return new TransactionInstruction({
    programId,
    data: Buffer.concat([discriminator("register_juror"), encU64(stake)]),
    keys: [
      meta(authority, true, true),
      meta(config, false, false),
      meta(juror, false, true),
      meta(authorityBondAccount, false, true),
      meta(stakesAuthority, false, false),
      meta(stakeVault, false, true),
      meta(SPL_TOKEN_PROGRAM_ID, false, false),
      meta(SystemProgram.programId, false, false),
    ],
  });
}

export function setJurorApprovalIx(
  admin: PublicKey,
  jurorAuthority: PublicKey,
  approved: boolean,
  programId: PublicKey = VERDICT_PROGRAM_ID,
): TransactionInstruction {
  const [config] = pda.config(programId);
  const [juror] = pda.juror(jurorAuthority, programId);

  return new TransactionInstruction({
    programId,
    data: Buffer.concat([discriminator("set_juror_approval"), encBool(approved)]),
    keys: [
      meta(admin, true, false),
      meta(config, false, false),
      meta(juror, false, true),
    ],
  });
}

export function commitVoteIx(
  jurorAuthority: PublicKey,
  marketId: bigint,
  commitment: Buffer,
  programId: PublicKey = VERDICT_PROGRAM_ID,
): TransactionInstruction {
  const [config] = pda.config(programId);
  const [vmarket] = pda.vmarket(marketId, programId);
  const [juror] = pda.juror(jurorAuthority, programId);
  const [vote] = pda.vote(vmarket, jurorAuthority, programId);

  return new TransactionInstruction({
    programId,
    data: Buffer.concat([discriminator("commit_vote"), encBytes32(commitment)]),
    keys: [
      meta(jurorAuthority, true, true),
      meta(config, false, false),
      meta(vmarket, false, true),
      meta(juror, false, true),
      meta(vote, false, true),
      meta(SystemProgram.programId, false, false),
    ],
  });
}

export function revealVoteIx(
  jurorAuthority: PublicKey,
  marketId: bigint,
  choice: Outcome,
  salt: Buffer,
  programId: PublicKey = VERDICT_PROGRAM_ID,
): TransactionInstruction {
  const [vmarket] = pda.vmarket(marketId, programId);
  const [vote] = pda.vote(vmarket, jurorAuthority, programId);

  return new TransactionInstruction({
    programId,
    data: Buffer.concat([
      discriminator("reveal_vote"),
      Buffer.from([outcomeByte(choice)]),
      encBytes32(salt),
    ]),
    keys: [
      meta(jurorAuthority, true, false),
      meta(vmarket, false, true),
      meta(vote, false, true),
    ],
  });
}

export function tallyIx(
  marketId: bigint,
  proposer: PublicKey,
  disputer: PublicKey,
  bondMint: PublicKey,
  programId: PublicKey = VERDICT_PROGRAM_ID,
): TransactionInstruction {
  const [config] = pda.config(programId);
  const [vmarket] = pda.vmarket(marketId, programId);
  const [bondsAuthority] = pda.bondsAuthority(programId);
  const bondVault = pda.associatedTokenAccount(bondsAuthority, bondMint);
  const proposerBondAccount = pda.associatedTokenAccount(proposer, bondMint);
  const disputerBondAccount = pda.associatedTokenAccount(disputer, bondMint);

  return new TransactionInstruction({
    programId,
    data: discriminator("tally"),
    keys: [
      meta(config, false, false),
      meta(vmarket, false, true),
      meta(bondsAuthority, false, false),
      meta(bondVault, false, true),
      meta(proposerBondAccount, false, true),
      meta(disputerBondAccount, false, true),
      meta(SPL_TOKEN_PROGRAM_ID, false, false),
    ],
  });
}

export function settleVoteIx(
  jurorAuthority: PublicKey,
  marketId: bigint,
  bondMint: PublicKey,
  programId: PublicKey = VERDICT_PROGRAM_ID,
): TransactionInstruction {
  const [config] = pda.config(programId);
  const [vmarket] = pda.vmarket(marketId, programId);
  const [vote] = pda.vote(vmarket, jurorAuthority, programId);
  const [juror] = pda.juror(jurorAuthority, programId);
  const [bondsAuthority] = pda.bondsAuthority(programId);
  const jurorBondAccount = pda.associatedTokenAccount(jurorAuthority, bondMint);
  const bondVault = pda.associatedTokenAccount(bondsAuthority, bondMint);

  return new TransactionInstruction({
    programId,
    data: discriminator("settle_vote"),
    keys: [
      meta(jurorAuthority, true, false),
      meta(config, false, false),
      meta(vmarket, false, false),
      meta(vote, false, true),
      meta(juror, false, true),
      meta(jurorBondAccount, false, true),
      meta(bondsAuthority, false, false),
      meta(bondVault, false, true),
      meta(SPL_TOKEN_PROGRAM_ID, false, false),
    ],
  });
}
