# @verdict-protocol/sdk

TypeScript client for [Verdict](../README.md), a program-enforced resolution
layer for prediction markets on Solana. Plugs into any market program with an
authority-based resolve function (reference integration: PREDICT's pm-AMM) via
CPI — this SDK builds and sends the transactions a market creator, proposer,
disputer, or juror needs, nothing more.

> **Devnet only.** The on-chain program is unaudited. Don't point real funds
> at it.

## Install

```bash
npm install @verdict-protocol/sdk
```

## Quickstart

```ts
import { Connection } from "@solana/web3.js";
import { Verdict, SOL_USD_FEED_ID, MOCK_USDC_MINT_DEVNET } from "@verdict-protocol/sdk";

const verdict = new Verdict(
  new Connection("https://api.devnet.solana.com", "confirmed"),
  wallet, // { publicKey, signTransaction }
);

const { marketId } = await verdict.createPriceMarket({
  creator: wallet.publicKey,
  collateralMint: MOCK_USDC_MINT_DEVNET,
  endTs: BigInt(Math.floor(Date.now() / 1000) + 86_400),
  name: "SOL > $200 by tomorrow",
  feedId: SOL_USD_FEED_ID,
  comparator: "gt",
  threshold: 20000n,       // integer at thresholdExpo
  thresholdExpo: -2,       // 20000 * 10^-2 = $200.00
  maxConfBps: 50,
  maxDelaySecs: 300n,
  rulesHash: Buffer.from(sha256HexOfYourRulesJson, "hex"),
  resolverRentLamports: 60_000_000n,
});

const market = await verdict.getMarket(marketId);
// market.status: "created" | "priceProposed" | "proposed"
//              | "voting" | "revealing" | "finalized" | "settled"
```

The full guide — creating optimistic markets, driving a market through the
price/dispute/jury paths, and the jury commit-reveal flow — is in the root
repo's [`/docs` integration page](../app/app/docs/page.tsx) and
[`docs/04-protocol-spec.md`](../docs/04-protocol-spec.md).

## What's in here

- Real `TransactionInstruction` builders for all 16 on-chain instructions
  (`instructions.ts`) — account orders and byte layouts match the Rust
  `#[derive(Accounts)]` structs exactly, proven against the deployed program
  by the on-chain test suite.
- Account decoders (`accounts.ts`) for `VerdictMarket`, `Config`, `Juror`,
  and `Vote`.
- PDA derivation (`pda.ts`) for every account the program and its pm-AMM
  integration use.
- Canonical rules hashing (`rules.ts`) and the jury commit-reveal scheme
  (`commitment.ts`), matching the on-chain program byte-for-byte.
- A thin `Verdict` client (`index.ts`) wiring all of the above together,
  plus `getMarket`/`getReceipt`/`listMarkets` reads via `getProgramAccounts`
  (no indexer needed).

Uses `@noble/hashes` and Web Crypto instead of `node:crypto` throughout, so
it works the same in Node and in the browser.

## License

MIT
