import { Buffer } from "buffer";
import { PublicKey } from "@solana/web3.js";

/**
 * Hand-decoded layouts matching `programs/verdict/src/state.rs` field-for-
 * field (verified against the same offsets the Rust test suite asserts on -
 * see `tests/price_path.rs`'s `STATUS_OFFSET` derivation). No IDL yet, so no
 * generated client; this is the plain-borsh equivalent for reads.
 */

export type MarketKind = "price" | "optimistic";
export type MarketStatus =
  | "created"
  | "priceProposed"
  | "proposed"
  | "voting"
  | "revealing"
  | "finalized"
  | "settled";
export type Comparator = "gt" | "gte" | "lt" | "lte";
export type Outcome = "yes" | "no";

const MARKET_STATUS: MarketStatus[] = [
  "created",
  "priceProposed",
  "proposed",
  "voting",
  "revealing",
  "finalized",
  "settled",
];
const COMPARATORS: Comparator[] = ["gt", "gte", "lt", "lte"];

function readPubkey(data: Buffer, offset: number): PublicKey {
  return new PublicKey(data.subarray(offset, offset + 32));
}

export interface VerdictMarket {
  marketId: bigint;
  pmMarket: PublicKey;
  creator: PublicKey;
  resolverBump: number;
  kind: MarketKind;
  rulesHash: Buffer;
  endTs: bigint;
  feedId: Buffer;
  comparator: Comparator;
  threshold: bigint;
  thresholdExpo: number;
  maxConfBps: number;
  maxDelaySecs: bigint;
  challengeWindowSecs: bigint;
  priceChallengeSecs: bigint;
  commitSecs: bigint;
  revealSecs: bigint;
  resolutionTimeoutSecs: bigint;
  minProposalBond: bigint;
  status: MarketStatus;
  escalated: boolean;
  evidencePublishTime: bigint;
  evidencePrice: bigint;
  evidenceConf: bigint;
  evidenceExpo: number;
  evidenceSubmitter: PublicKey;
  phaseDeadline: bigint;
  proposer: PublicKey;
  proposedOutcome: Outcome;
  proposalBond: bigint;
  disputer: PublicKey;
  disputeBond: bigint;
  yesVotes: number;
  noVotes: number;
  commits: number;
  reveals: number;
  finalOutcome: Outcome;
  finalizedAt: bigint;
  settledAt: bigint;
  bump: number;
  rewardPerJuror: bigint;
}

export function decodeVerdictMarket(data: Buffer): VerdictMarket {
  let o = 8; // discriminator
  const marketId = data.readBigUInt64LE(o); o += 8;
  const pmMarket = readPubkey(data, o); o += 32;
  const creator = readPubkey(data, o); o += 32;
  const resolverBump = data.readUInt8(o); o += 1;
  const kind: MarketKind = data.readUInt8(o) === 0 ? "price" : "optimistic"; o += 1;
  const rulesHash = data.subarray(o, o + 32); o += 32;
  const endTs = data.readBigInt64LE(o); o += 8;
  const feedId = data.subarray(o, o + 32); o += 32;
  const comparator = COMPARATORS[data.readUInt8(o)]; o += 1;
  const threshold = data.readBigInt64LE(o); o += 8;
  const thresholdExpo = data.readInt32LE(o); o += 4;
  const maxConfBps = data.readUInt16LE(o); o += 2;
  const maxDelaySecs = data.readBigInt64LE(o); o += 8;
  const challengeWindowSecs = data.readBigInt64LE(o); o += 8;
  const priceChallengeSecs = data.readBigInt64LE(o); o += 8;
  const commitSecs = data.readBigInt64LE(o); o += 8;
  const revealSecs = data.readBigInt64LE(o); o += 8;
  const resolutionTimeoutSecs = data.readBigInt64LE(o); o += 8;
  const minProposalBond = data.readBigUInt64LE(o); o += 8;
  const status = MARKET_STATUS[data.readUInt8(o)]; o += 1;
  const escalated = data.readUInt8(o) === 1; o += 1;
  const evidencePublishTime = data.readBigInt64LE(o); o += 8;
  const evidencePrice = data.readBigInt64LE(o); o += 8;
  const evidenceConf = data.readBigUInt64LE(o); o += 8;
  const evidenceExpo = data.readInt32LE(o); o += 4;
  const evidenceSubmitter = readPubkey(data, o); o += 32;
  const phaseDeadline = data.readBigInt64LE(o); o += 8;
  const proposer = readPubkey(data, o); o += 32;
  const proposedOutcome: Outcome = data.readUInt8(o) === 0 ? "yes" : "no"; o += 1;
  const proposalBond = data.readBigUInt64LE(o); o += 8;
  const disputer = readPubkey(data, o); o += 32;
  const disputeBond = data.readBigUInt64LE(o); o += 8;
  const yesVotes = data.readUInt16LE(o); o += 2;
  const noVotes = data.readUInt16LE(o); o += 2;
  const commits = data.readUInt16LE(o); o += 2;
  const reveals = data.readUInt16LE(o); o += 2;
  const finalOutcome: Outcome = data.readUInt8(o) === 0 ? "yes" : "no"; o += 1;
  const finalizedAt = data.readBigInt64LE(o); o += 8;
  const settledAt = data.readBigInt64LE(o); o += 8;
  const bump = data.readUInt8(o); o += 1;
  const rewardPerJuror = data.readBigUInt64LE(o); o += 8;

  return {
    marketId, pmMarket, creator, resolverBump, kind, rulesHash: Buffer.from(rulesHash),
    endTs, feedId: Buffer.from(feedId), comparator, threshold, thresholdExpo, maxConfBps,
    maxDelaySecs, challengeWindowSecs, priceChallengeSecs, commitSecs, revealSecs,
    resolutionTimeoutSecs, minProposalBond, status, escalated, evidencePublishTime,
    evidencePrice, evidenceConf, evidenceExpo, evidenceSubmitter, phaseDeadline, proposer,
    proposedOutcome, proposalBond, disputer, disputeBond, yesVotes, noVotes, commits,
    reveals, finalOutcome, finalizedAt, settledAt, bump, rewardPerJuror,
  };
}

export interface Config {
  admin: PublicKey;
  bondMint: PublicKey;
  minProposalBond: bigint;
  challengeWindowSecs: bigint;
  priceChallengeSecs: bigint;
  commitSecs: bigint;
  revealSecs: bigint;
  minJurorStake: bigint;
  juryQuorum: number;
  slashBps: number;
  resolutionTimeoutSecs: bigint;
  marketCounter: bigint;
  idOffset: bigint;
  allowlistJurors: boolean;
  bump: number;
}

export interface Juror {
  authority: PublicKey;
  stake: bigint;
  activeDisputes: number;
  approved: boolean;
  votesCast: number;
  slashedTotal: bigint;
  bump: number;
}

export function decodeJuror(data: Buffer): Juror {
  let o = 8;
  const authority = readPubkey(data, o); o += 32;
  const stake = data.readBigUInt64LE(o); o += 8;
  const activeDisputes = data.readUInt16LE(o); o += 2;
  const approved = data.readUInt8(o) === 1; o += 1;
  const votesCast = data.readUInt32LE(o); o += 4;
  const slashedTotal = data.readBigUInt64LE(o); o += 8;
  const bump = data.readUInt8(o); o += 1;
  return { authority, stake, activeDisputes, approved, votesCast, slashedTotal, bump };
}

export interface Vote {
  commitment: Buffer;
  revealed: boolean;
  choice: Outcome | null;
  settled: boolean;
}

export function decodeVote(data: Buffer): Vote {
  let o = 8;
  const commitment = Buffer.from(data.subarray(o, o + 32)); o += 32;
  const revealed = data.readUInt8(o) === 1; o += 1;
  const hasChoice = data.readUInt8(o) === 1; o += 1;
  let choice: Outcome | null = null;
  if (hasChoice) {
    choice = data.readUInt8(o) === 0 ? "yes" : "no";
    o += 1;
  }
  const settled = data.readUInt8(o) === 1; o += 1;
  return { commitment, revealed, choice, settled };
}

export function decodeConfig(data: Buffer): Config {
  let o = 8;
  const admin = readPubkey(data, o); o += 32;
  const bondMint = readPubkey(data, o); o += 32;
  const minProposalBond = data.readBigUInt64LE(o); o += 8;
  const challengeWindowSecs = data.readBigInt64LE(o); o += 8;
  const priceChallengeSecs = data.readBigInt64LE(o); o += 8;
  const commitSecs = data.readBigInt64LE(o); o += 8;
  const revealSecs = data.readBigInt64LE(o); o += 8;
  const minJurorStake = data.readBigUInt64LE(o); o += 8;
  const juryQuorum = data.readUInt8(o); o += 1;
  const slashBps = data.readUInt16LE(o); o += 2;
  const resolutionTimeoutSecs = data.readBigInt64LE(o); o += 8;
  const marketCounter = data.readBigUInt64LE(o); o += 8;
  const idOffset = data.readBigUInt64LE(o); o += 8;
  const allowlistJurors = data.readUInt8(o) === 1; o += 1;
  const bump = data.readUInt8(o); o += 1;
  return {
    admin, bondMint, minProposalBond, challengeWindowSecs, priceChallengeSecs,
    commitSecs, revealSecs, minJurorStake, juryQuorum, slashBps,
    resolutionTimeoutSecs, marketCounter, idOffset, allowlistJurors, bump,
  };
}
