/**
 * Devnet-only, per Verdict's non-negotiables (pm-AMM is unaudited - see
 * CLAUDE.md). Every page that reads or writes chain state points here.
 */
export const DEVNET_RPC_ENDPOINT =
  process.env.NEXT_PUBLIC_SOLANA_RPC ?? "https://api.devnet.solana.com";
