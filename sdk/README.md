# @verdict-protocol/sdk

A toolkit for settling prediction markets on Solana **fairly and
automatically**, instead of trusting one person to decide who won.

> **Devnet only.** The on-chain program is unaudited. Don't point real funds
> at it.

## The idea, in plain words

A prediction market is a bet on a yes/no question - "Will SOL be above $200
tomorrow?", "Did the election go this way?". Someone has to decide, once the
question's deadline passes, whether the answer was YES or NO, so the right
side gets paid. That someone is usually a single admin account, which means
they could get it wrong, get bribed, or just disappear.

Verdict replaces that one person with rules written down in advance:

- If the question has a real-world price attached to it (like "SOL above
  $200"), the program reads the price itself from Pyth, an oracle network,
  and decides automatically. No human involved.
- If it's a question nothing can price automatically ("did the event
  happen?"), someone proposes an answer and puts up a deposit. If nobody
  disagrees, that answer wins. If someone does disagree, a panel of jurors -
  ordinary people who staked their own money to have a say - votes on it in
  secret and then reveals their vote, and majority wins.

This package is how your app talks to that program: creating a market,
checking what's happening with one, and moving it through to a final,
verifiable answer.

## Install

```bash
npm install @verdict-protocol/sdk
```

That's it - no build step, no Rust, no Anchor. It's a normal TypeScript
package that works in a Node script or in a browser app (Next.js, Vite,
whatever you're using) exactly the same way.

## What you need before you touch any code

1. **A Solana devnet connection.** `https://api.devnet.solana.com` works for
   testing.
2. **A wallet with devnet SOL** in it, for whichever account is doing the
   action (creating a market, voting, etc.). Get free devnet SOL from a
   faucet or `solana airdrop`.
3. **Nothing else.** You are not deploying a program. You're calling one that
   already exists on devnet. There's no sign-in and no API key, either -
   unlike RPC infra (Helius, Alchemy) that gates usage behind an account,
   Verdict has no centralized service to authenticate against. Connecting
   your wallet is the only authentication it has: the signature on each
   transaction is both your identity and your authorization, in one step.

## Step 1: connect

```ts
import { Connection } from "@solana/web3.js";
import { Verdict } from "@verdict-protocol/sdk";

const verdict = new Verdict(
  new Connection("https://api.devnet.solana.com", "confirmed"),
  wallet, // anything with { publicKey, signTransaction } - a wallet-adapter
          // wallet, a Keypair wrapper, whatever you already have
);
```

`verdict` is now your one object for everything below.

## Step 2: write down your rules, and lock them in

Before creating a market, decide exactly how it resolves, and turn that into
a hash (a short fingerprint of the rules text). The hash goes on-chain
permanently - nobody can quietly change the rules after the fact, because
anyone can re-hash the same rules text and check it still matches.

```ts
import { rulesHash } from "@verdict-protocol/sdk";

const rules = {
  version: 1 as const,
  kind: "price" as const,
  question: "Will SOL be above $200 at this time tomorrow?",
  feed_id: "ef0d8b6fda2ceba41da15d4095d1da392a0d2f8ed0c6c7bc0f4cfac8c280b56d", // SOL/USD
  comparator: "gt" as const,     // "gt" | "gte" | "lt" | "lte"
  threshold: "20000",            // $200.00, see thresholdExpo below
  observation: "pyth",
  end_ts: Math.floor(Date.now() / 1000) + 86_400, // 24 hours from now
  max_delay_secs: 300,
  max_conf_bps: 50,
  fallback: "void",
};

const hash = rulesHash(rules); // a Buffer - pass this straight to createPriceMarket
```

You don't have to use this exact object shape for your own records - it's
just the one Verdict's own UI uses, so matching it means your markets show up
correctly there too. All that matters on-chain is that the hash is a sha256
of *something* you can show people later.

## Step 3: create the market

There are two kinds.

**A price market** - the question has a number attached, and Pyth can answer
it automatically once the deadline passes. Nobody has to do anything after
creating it (unless the price feed goes quiet - see "Keeping things moving"
below).

```ts
import { MOCK_USDC_MINT_DEVNET, SOL_USD_FEED_ID } from "@verdict-protocol/sdk";

const { marketId } = await verdict.createPriceMarket({
  creator: wallet.publicKey,
  collateralMint: MOCK_USDC_MINT_DEVNET, // the token people bet with
  endTs: BigInt(rules.end_ts),           // when the question closes
  name: "SOL > $200 by tomorrow",        // short label, 64 characters max
  feedId: SOL_USD_FEED_ID,               // which Pyth price feed to read
  comparator: "gt",
  threshold: 20000n,
  thresholdExpo: -2,                     // 20000 * 10^-2 = $200.00
  maxConfBps: 50,                        // ignore a price reading that's too uncertain
  maxDelaySecs: 300n,                    // how late the price reading can arrive
  rulesHash: hash,
  resolverRentLamports: 60_000_000n,     // ~0.06 SOL, covers one-time account setup costs
});
```

**An optimistic market** - a question no program can price on its own
("did X happen?"). Someone proposes the answer; if nobody challenges it, it
stands.

```ts
await verdict.createOptimisticMarket({
  creator: wallet.publicKey,
  collateralMint: MOCK_USDC_MINT_DEVNET,
  endTs: BigInt(Math.floor(Date.now() / 1000) + 86_400),
  name: "Did the event happen as described?",
  rulesHash: hash,
  resolverRentLamports: 60_000_000n,
});
```

Either call gives you back a `marketId` - hang onto it, it's how you look the
market up again.

## Step 4: check on it

```ts
const market = await verdict.getMarket(marketId);
console.log(market.status);
// one of: "created" | "priceProposed" | "proposed" | "voting"
//       | "revealing" | "finalized" | "settled"

const everyMarket = await verdict.listMarkets();
```

## Step 5: get it to a final answer

**Price markets** usually settle themselves - once the deadline passes,
anyone (your app, a script, a stranger) can post the Pyth price and push it
through:

```ts
await verdict.submitPriceEvidence(submitter, marketId, priceUpdateAccount);
await verdict.finalizePrice(marketId);   // after a short safety window
await verdict.settle(marketId);          // pays out the correct side
```

**Optimistic markets** go through a proposal, and a dispute if someone
disagrees:

```ts
await verdict.proposeOutcome(proposer, marketId, "yes", bondMint);

// nobody disagreed within the window? anyone can finalize it:
await verdict.finalizeUndisputed(marketId, proposer, bondMint);

// somebody disagreed instead:
await verdict.dispute(disputer, marketId, bondMint);
// ...jurors vote (see "Being a juror" below)...
await verdict.tally(marketId, proposer, disputer, bondMint);

// either way, once it's decided:
await verdict.settle(marketId);
```

**Keeping things moving:** if a price market's deadline passes and nobody
ever posts a price, anyone can call `verdict.escalateStale(marketId)` to send
it down the dispute path instead, so it still resolves.

## Step 6: read the receipt

Anyone can check how and why a market settled, with no wallet and no
transaction required:

```ts
const receipt = await verdict.getReceipt(marketId); // same data as getMarket
```

It carries the rules hash, the evidence (price, or vote tally), and the
final answer - everything needed to independently check the market was
resolved correctly.

## Being a juror

Jurors stake their own tokens for the right to vote on disputed markets, and
vote in two steps - commit, then reveal - so nobody can just copy the
leading answer at the last second.

```ts
import { generateSalt, computeCommitment } from "@verdict-protocol/sdk";

await verdict.registerJuror(authority, stakeAmount, bondMint);
// an admin has to approve you before you can vote (this MVP uses an allowlist)

const salt = generateSalt();                                      // save this!
const commitment = computeCommitment(marketId, "yes", salt, authority);
await verdict.commitVote(authority, marketId, commitment);        // step 1: commit, secretly

await verdict.revealVote(authority, marketId, "yes", salt);       // step 2: reveal
await verdict.settleVote(authority, marketId, bondMint);          // claim your reward if you voted with the majority
```

If you lose the salt, you can't reveal your vote - write it down somewhere
safe the moment you generate it.

## What this package deliberately doesn't do

It doesn't let you buy or sell YES/NO shares - that's trading, which happens
directly on the underlying market program (pm-AMM), not through Verdict.
This package is scoped to one job: getting a market to a correct, provable
answer.

## Everything exported

- **The client** - `Verdict` (everything above).
- **Rules & hashing** - `rulesHash`, `rulesHashHex`, `canonicalRulesJson`.
- **Jury commit-reveal** - `generateSalt`, `computeCommitment`.
- **Constants** - `VERDICT_PROGRAM_ID`, `MOCK_USDC_MINT_DEVNET`,
  `SOL_USD_FEED_ID`, `BTC_USD_FEED_ID`, and the rest in `constants.ts`.
- **Lower-level tools**, if you need to build your own transactions instead
  of using the `Verdict` client: PDA derivation (`pda.*`), account decoders
  (`decodeVerdictMarket`, `decodeJuror`, `decodeVote`), and raw instruction
  builders (`instructions.ts`) - every account order and byte layout matches
  the on-chain program exactly, proven against it by the program's own test
  suite.

Built with `@noble/hashes` and Web Crypto instead of `node:crypto`, so every
one of the above works identically whether you call it from a Node script or
from code running in someone's browser.

## Learn more

The full protocol spec - every instruction, every error, every timing rule -
is in [`docs/04-protocol-spec.md`](../docs/04-protocol-spec.md) of the main
repo. [`docs/07-sdk-and-frontend.md`](../docs/07-sdk-and-frontend.md) has the
same material as this README with more implementation detail.

## License

MIT
