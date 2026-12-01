import type { Connection } from "@solana/web3.js";
import { PublicKey } from "@solana/web3.js";
import { VERDICT_PROGRAM_ID_PLACEHOLDER } from "./constants.js";

export * from "./constants.js";
export * from "./pda.js";
export * from "./rules.js";
export * from "./commitment.js";

export interface VerdictWallet {
  publicKey: PublicKey;
  signTransaction: <T>(tx: T) => Promise<T>;
}

/**
 * Client skeleton — method bodies land once the Anchor IDL exists
 * (regenerated after every on-chain instruction, per CLAUDE.md's working
 * style). Each throws until then rather than silently no-op'ing, so a
 * caller can't mistake a stub for a real call.
 */
export class Verdict {
  constructor(
    public readonly connection: Connection,
    public readonly wallet: VerdictWallet,
    public readonly programId: PublicKey = VERDICT_PROGRAM_ID_PLACEHOLDER,
  ) {}

  async createPriceMarket(_args: {
    question: string;
    feed: string;
    comparator: "gt" | "gte" | "lt" | "lte";
    threshold: number;
    endTs: number;
  }): Promise<{ marketId: bigint; pmMarket: PublicKey }> {
    throw new Error("not implemented: waiting on Verdict IDL (create_price_market)");
  }

  async createOptimisticMarket(_args: {
    question: string;
    resolutionSource: string;
    endTs: number;
  }): Promise<{ marketId: bigint; pmMarket: PublicKey }> {
    throw new Error("not implemented: waiting on Verdict IDL (create_optimistic_market)");
  }

  async settle(_marketId: bigint): Promise<void> {
    throw new Error("not implemented: waiting on Verdict IDL (settle orchestrator)");
  }

  async getMarket(_marketId: bigint): Promise<unknown> {
    throw new Error("not implemented: waiting on Verdict IDL");
  }

  async getReceipt(_marketId: bigint): Promise<unknown> {
    throw new Error("not implemented: waiting on Verdict IDL");
  }

  async listMarkets(): Promise<unknown[]> {
    throw new Error("not implemented: waiting on Verdict IDL");
  }
}
