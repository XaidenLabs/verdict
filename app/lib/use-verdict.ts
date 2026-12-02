"use client";

import { useMemo } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { Verdict, type VerdictWallet } from "@verdict-protocol/sdk";

/** Returns a `Verdict` client wired to the connected wallet, or `null` if none is connected. */
export function useVerdict(): Verdict | null {
  const { connection } = useConnection();
  const { publicKey, signTransaction } = useWallet();

  return useMemo(() => {
    if (!publicKey || !signTransaction) return null;
    const wallet: VerdictWallet = { publicKey, signTransaction };
    return new Verdict(connection, wallet);
  }, [connection, publicKey, signTransaction]);
}
