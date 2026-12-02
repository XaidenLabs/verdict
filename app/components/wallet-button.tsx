"use client";

import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";

/** Thin wrapper so every page imports one local component, not the library's directly. */
export function WalletButton() {
  return <WalletMultiButton />;
}
