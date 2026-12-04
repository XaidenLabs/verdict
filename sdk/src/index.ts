import {
  ComputeBudgetProgram,
  PublicKey,
  Transaction,
  type Connection,
  type TransactionInstruction,
} from "@solana/web3.js";

import { accountDiscriminator, base58Encode } from "./borsh.js";
import { VERDICT_PROGRAM_ID } from "./constants.js";
import {
  createOptimisticMarketIx,
  createPriceMarketIx,
  disputeIx,
  escalateStaleIx,
  executeSettlementIx,
  finalizePriceIx,
  finalizeUndisputedIx,
  proposeOutcomeIx,
  registerJurorIx,
  revealVoteIx,
  settleVoteIx,
  setJurorApprovalIx,
  submitPriceEvidenceIx,
  tallyIx,
  commitVoteIx,
  type Comparator,
  type CreateOptimisticMarketArgs,
  type CreatePriceMarketArgs,
  type Outcome,
} from "./instructions.js";
import {
  decodeVerdictMarket,
  decodeJuror,
  decodeVote,
  type VerdictMarket,
  type Juror,
  type Vote,
} from "./accounts.js";
import { pda } from "./pda.js";

export * from "./constants.js";
export * from "./pda.js";
export * from "./rules.js";
export * from "./commitment.js";
export * from "./borsh.js";
export * from "./accounts.js";
export * from "./instructions.js";

export interface VerdictWallet {
  publicKey: PublicKey;
  signTransaction: <T extends Transaction>(tx: T) => Promise<T>;
}

/**
 * Thin client over the real instruction builders in `instructions.ts`.
 * No generated Anchor IDL client yet, so every call here builds and signs
 * a plain `Transaction` by hand - same account orders the LiteSVM test
 * suite exercises against the compiled program.
 */
export class Verdict {
  constructor(
    public readonly connection: Connection,
    public readonly wallet: VerdictWallet,
    public readonly programId: PublicKey = VERDICT_PROGRAM_ID,
  ) {}

  private async send(ixs: TransactionInstruction[]): Promise<string> {
    // pm-AMM's CPI math (esp. initialize_market against the live, pooled-AMM
    // binary - see docs/09 D16/D17) can exceed Solana's default 200k CU
    // budget per transaction. Request the max to stay well clear of it.
    const computeBudgetIx = ComputeBudgetProgram.setComputeUnitLimit({ units: 1_400_000 });
    const tx = new Transaction().add(computeBudgetIx, ...ixs);
    tx.feePayer = this.wallet.publicKey;
    const { blockhash, lastValidBlockHeight } = await this.connection.getLatestBlockhash();
    tx.recentBlockhash = blockhash;
    const signed = await this.wallet.signTransaction(tx);
    const sig = await this.connection.sendRawTransaction(signed.serialize());
    await this.connection.confirmTransaction({ signature: sig, blockhash, lastValidBlockHeight });
    return sig;
  }

  /** Reads `Config.id_offset + Config.market_counter` to predict the next `market_id`. */
  async nextMarketId(): Promise<bigint> {
    const [config] = pda.config(this.programId);
    const info = await this.connection.getAccountInfo(config);
    if (!info) throw new Error("Config not initialized - call initialize_config first");
    const { decodeConfig } = await import("./accounts.js");
    const cfg = decodeConfig(info.data);
    return cfg.idOffset + cfg.marketCounter;
  }

  async createPriceMarket(args: {
    creator: PublicKey;
    collateralMint: PublicKey;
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
    /** bps, 5000 = 50/50; passed straight through to pm-AMM. Defaults to 5000. */
    initialPriceBps?: number;
  }): Promise<{ marketId: bigint; pmMarket: PublicKey; signature: string }> {
    const marketId = await this.nextMarketId();
    const built = this.buildPmAmmAccounts(marketId);
    const full: CreatePriceMarketArgs = {
      ...args,
      marketId,
      ...built,
      initialPriceBps: args.initialPriceBps ?? 5000,
    };
    const ix = createPriceMarketIx(full, this.programId);
    const signature = await this.send([ix]);
    return { marketId, pmMarket: built.market, signature };
  }

  async createOptimisticMarket(args: {
    creator: PublicKey;
    collateralMint: PublicKey;
    endTs: bigint;
    name: string;
    rulesHash: Buffer;
    resolverRentLamports: bigint;
    /** bps, 5000 = 50/50; passed straight through to pm-AMM. Defaults to 5000. */
    initialPriceBps?: number;
  }): Promise<{ marketId: bigint; pmMarket: PublicKey; signature: string }> {
    const marketId = await this.nextMarketId();
    const built = this.buildPmAmmAccounts(marketId);
    const full: CreateOptimisticMarketArgs = {
      ...args,
      marketId,
      ...built,
      initialPriceBps: args.initialPriceBps ?? 5000,
    };
    const ix = createOptimisticMarketIx(full, this.programId);
    const signature = await this.send([ix]);
    return { marketId, pmMarket: built.market, signature };
  }

  private buildPmAmmAccounts(marketId: bigint) {
    const [market] = pda.pmMarket(marketId);
    const [yesMint] = pda.yesMint(market);
    const [noMint] = pda.noMint(market);
    const [vault] = pda.vault(market);
    const [poolYes] = pda.poolYes(market);
    const [poolNo] = pda.poolNo(market);
    const [yesMetadata] = pda.metadata(yesMint);
    const [noMetadata] = pda.metadata(noMint);
    return { market, yesMint, noMint, vault, poolYes, poolNo, yesMetadata, noMetadata };
  }

  async submitPriceEvidence(submitter: PublicKey, marketId: bigint, priceUpdate: PublicKey) {
    return this.send([submitPriceEvidenceIx(submitter, marketId, priceUpdate, this.programId)]);
  }

  async finalizePrice(marketId: bigint) {
    return this.send([finalizePriceIx(marketId, this.programId)]);
  }

  async escalateStale(marketId: bigint) {
    return this.send([escalateStaleIx(marketId, this.programId)]);
  }

  async proposeOutcome(proposer: PublicKey, marketId: bigint, outcome: Outcome, bondMint: PublicKey) {
    return this.send([proposeOutcomeIx(proposer, marketId, outcome, bondMint, this.programId)]);
  }

  async dispute(disputer: PublicKey, marketId: bigint, bondMint: PublicKey) {
    return this.send([disputeIx(disputer, marketId, bondMint, this.programId)]);
  }

  async finalizeUndisputed(marketId: bigint, proposer: PublicKey, bondMint: PublicKey) {
    return this.send([finalizeUndisputedIx(marketId, proposer, bondMint, this.programId)]);
  }

  async registerJuror(authority: PublicKey, stake: bigint, bondMint: PublicKey) {
    return this.send([registerJurorIx(authority, stake, bondMint, this.programId)]);
  }

  async setJurorApproval(admin: PublicKey, jurorAuthority: PublicKey, approved: boolean) {
    return this.send([setJurorApprovalIx(admin, jurorAuthority, approved, this.programId)]);
  }

  async commitVote(jurorAuthority: PublicKey, marketId: bigint, commitment: Buffer) {
    return this.send([commitVoteIx(jurorAuthority, marketId, commitment, this.programId)]);
  }

  async revealVote(jurorAuthority: PublicKey, marketId: bigint, choice: Outcome, salt: Buffer) {
    return this.send([revealVoteIx(jurorAuthority, marketId, choice, salt, this.programId)]);
  }

  async tally(marketId: bigint, proposer: PublicKey, disputer: PublicKey, bondMint: PublicKey) {
    return this.send([tallyIx(marketId, proposer, disputer, bondMint, this.programId)]);
  }

  async settleVote(jurorAuthority: PublicKey, marketId: bigint, bondMint: PublicKey) {
    return this.send([settleVoteIx(jurorAuthority, marketId, bondMint, this.programId)]);
  }

  /**
   * Pushes a `Finalized` market's `final_outcome` into pm-AMM. Does not try
   * to auto-drive the earlier phases (submitting price evidence, proposing/
   * disputing, revealing votes) - those need data or participants this
   * client doesn't have on its own. Call the specific instruction for
   * whichever phase `getMarket()` says the market is actually in.
   */
  async settle(marketId: bigint): Promise<string> {
    const market = await this.getMarket(marketId);
    if (!market) throw new Error(`market ${marketId} not found`);
    if (market.status !== "finalized") {
      throw new Error(
        `market ${marketId} is in status "${market.status}", not "finalized" - ` +
          `drive it through the price/optimistic/jury path first`,
      );
    }
    return this.send([executeSettlementIx(marketId, market.pmMarket, this.programId)]);
  }

  async getJuror(authority: PublicKey): Promise<Juror | null> {
    const [juror] = pda.juror(authority, this.programId);
    const info = await this.connection.getAccountInfo(juror);
    if (!info) return null;
    return decodeJuror(info.data);
  }

  async getVote(marketId: bigint, jurorAuthority: PublicKey): Promise<Vote | null> {
    const [vmarket] = pda.vmarket(marketId, this.programId);
    const [vote] = pda.vote(vmarket, jurorAuthority, this.programId);
    const info = await this.connection.getAccountInfo(vote);
    if (!info) return null;
    return decodeVote(info.data);
  }

  async getMarket(marketId: bigint): Promise<VerdictMarket | null> {
    const [vmarket] = pda.vmarket(marketId, this.programId);
    const info = await this.connection.getAccountInfo(vmarket);
    if (!info) return null;
    return decodeVerdictMarket(info.data);
  }

  /** Same data as `getMarket`, read as the public settlement receipt. */
  async getReceipt(marketId: bigint): Promise<VerdictMarket | null> {
    return this.getMarket(marketId);
  }

  async listMarkets(): Promise<VerdictMarket[]> {
    const disc = accountDiscriminator("VerdictMarket");
    const accounts = await this.connection.getProgramAccounts(this.programId, {
      filters: [{ memcmp: { offset: 0, bytes: base58Encode(disc) } }],
    });
    return accounts.map(({ account }) => decodeVerdictMarket(account.data));
  }
}
