"use client";

import { useMemo } from "react";
import { Buffer } from "buffer";
import { ConnectionProvider, WalletProvider } from "@solana/wallet-adapter-react";
import { WalletModalProvider } from "@solana/wallet-adapter-react-ui";
import {
  PhantomWalletAdapter,
  SolflareWalletAdapter,
} from "@solana/wallet-adapter-wallets";
import { DEVNET_RPC_ENDPOINT } from "@/lib/solana";

import "@solana/wallet-adapter-react-ui/styles.css";

if (typeof window !== "undefined") {
  // @solana/web3.js and the wallet adapters expect a global Buffer in the
  // browser; Turbopack doesn't polyfill node builtins the way webpack did.
  // Always install the full `buffer` package here rather than only when
  // `globalThis.Buffer` is undefined - some other bundled dependency can
  // leave behind a partial shim (missing e.g. `writeBigUInt64LE`) that a
  // presence check alone wouldn't catch.
  globalThis.Buffer = Buffer;
}

export function SolanaProvider({ children }: { children: React.ReactNode }) {
  const wallets = useMemo(
    () => [new PhantomWalletAdapter(), new SolflareWalletAdapter()],
    [],
  );

  return (
    <ConnectionProvider endpoint={DEVNET_RPC_ENDPOINT}>
      <WalletProvider wallets={wallets} autoConnect>
        <WalletModalProvider>{children}</WalletModalProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
}
