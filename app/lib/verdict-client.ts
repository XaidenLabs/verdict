import { Connection, PublicKey, type Transaction } from "@solana/web3.js";
import { Verdict, type VerdictWallet, type Config, decodeConfig, pda, VERDICT_PROGRAM_ID } from "@verdict-protocol/sdk";
import { DEVNET_RPC_ENDPOINT } from "./solana";

/**
 * A read-only `Verdict` client: `signTransaction` throws if anything ever
 * calls it. Reads (`getMarket`, `getReceipt`, `listMarkets`) never touch the
 * wallet, so this is safe to use with no wallet connected - the receipt page
 * explicitly needs that (docs/08: "must work with no wallet connected").
 */
const readOnlyWallet: VerdictWallet = {
  publicKey: PublicKey.default,
  signTransaction: async <T extends Transaction>(_tx: T): Promise<T> => {
    throw new Error("read-only client: connect a wallet to send transactions");
  },
};

let cached: Verdict | null = null;

export function readOnlyVerdictClient(): Verdict {
  if (!cached) {
    cached = new Verdict(new Connection(DEVNET_RPC_ENDPOINT, "confirmed"), readOnlyWallet);
  }
  return cached;
}

export function verdictClient(connection: Connection, wallet: VerdictWallet): Verdict {
  return new Verdict(connection, wallet);
}

export async function fetchConfig(
  connection: Connection,
  programId: PublicKey = VERDICT_PROGRAM_ID,
): Promise<Config | null> {
  const [config] = pda.config(programId);
  const info = await connection.getAccountInfo(config);
  if (!info) return null;
  return decodeConfig(info.data);
}
