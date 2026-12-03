# Verdict

**Trade uncertainty. Settle with certainty.**

**Live app:** [verdict-seven-phi.vercel.app](https://verdict-seven-phi.vercel.app/)

Verdict is a resolution layer for prediction markets on Solana. It is a program
that decides, automatically and verifiably, who won a prediction market, so no
single person ever has to be trusted to make that call honestly.

It plugs into PREDICT's open-source [pm-AMM](https://github.com/Mattdgn/pm-amm)
market engine over CPI (cross-program invocation, explained below) and replaces
"an admin account decides who won" with rules that are locked on-chain the
moment a market is created and can never be changed afterward.

> **Devnet only, by design.** pm-AMM is unaudited (its own README says so), and
> Verdict has not gone through a third-party audit either. Everything described
> below is real and runs on Solana's public devnet: real transactions, real
> accounts, real money in the sense that devnet SOL and mock USDC have value
> inside this system, just not outside it. Treat it exactly like you would any
> pre-audit protocol: don't point mainnet funds at it.

---

## 1. What problem this solves, in plain terms

A prediction market is a bet on a question with a yes/no answer: "Will SOL be
above $200 on March 1st?" People trade shares that pay out if their side wins.

Every prediction market needs someone, or something, to look at what actually
happened and declare the winner. That's called **resolution**. Almost every
prediction market on Solana today, pm-AMM included, resolves with **one admin
account**. Whoever controls that account's private key can:

- get the answer wrong by mistake,
- get bribed to pick the losing side on purpose,
- disappear and never resolve the market at all,
- or simply change their mind about what the question meant after people have
  already traded on it.

Traders have no way to verify any of this in advance. They just have to trust
the admin. pm-AMM's own documentation states this plainly as a known gap:
*"admin-only resolution (no oracle integration)."*

Verdict removes that trust requirement. A market created through Verdict is
resolved by rules written down and locked on-chain before anyone trades, and
checked by code, a price feed, or a jury of staked strangers, never by a single
person's say-so.

---

## 2. How Verdict resolves a market, step by step

Every market goes through up to four stages, depending on what kind of
question it is. Here's the plain-language version of each:

**Stage 1: Compile and commit (happens for every market, at creation)**
The person creating the market fills out a form: what's the question, what
decides it (a price feed, or a human judgment call), when does it expire, and
what happens in edge cases. All of that gets turned into a small JSON document,
hashed (turned into a fixed-length fingerprint), and that fingerprint is stored
on the Solana blockchain at the moment the market is created. From that point
on, **nobody, including the creator, including Verdict's own developers, can
change those rules.** Anyone can later recompute the hash from the original
rules and confirm nothing was altered.

**Stage 2a: Auto-settle (for questions with a real-world price, e.g. "Will SOL be above $X?")**
Once the market's deadline passes, anyone (not just the creator) can submit a
live price update from [Pyth Network](https://pyth.network), a decentralized
oracle that publishes continuously verified prices on-chain. Verdict checks
that the price update is recent enough, confident enough, and actually signed
by Pyth, then uses it to decide the outcome automatically. If someone submits
a slightly late or slightly wrong price, anyone else can submit an *earlier*
valid one during a short challenge window, so there's no benefit to
cherry-picking a favorable price.

**Stage 2b: Optimistic proposal (for everything a price feed can't answer, e.g. "Did the home team win?")**
Anyone can propose what they believe the correct answer is, backing that claim
with a bond (money they lose if they're proven wrong). If nobody disputes the
proposal within a set window, it becomes final automatically; most honest
proposals end here, with no human vote needed.

**Stage 3: Dispute, sent to a human jury**
If someone believes a proposal is wrong, they can challenge it by posting a
matching bond. That sends the market to a jury: a pool of people who staked
their own tokens for the right to vote. Jurors vote using a two-step
**commit-reveal** scheme (explained in the glossary below) so nobody can see
how others voted before casting their own, which stops people from simply
copying the current leading answer. It's one juror, one vote, regardless of
how much they staked, unlike governance systems where the biggest token
holder can simply outvote everyone else.

**Stage 4: Settlement and the public receipt**
Once an outcome is final, by price, by an unchallenged proposal, or by a jury
vote, a settlement instruction executes the result against the actual market
(the pm-AMM pool holding everyone's trades), paying out the winning side.
Every piece of evidence used along the way, the price, the vote tally, the
proposal, stays on-chain. A public **receipt** page recomputes the original
rules hash and shows, step by step, exactly why the market paid out the way it
did, so anyone, a trader, a journalist, a regulator, can audit the outcome
without needing to trust Verdict's word for it.

| Stage | What happens | The exact on-chain instructions involved |
|---|---|---|
| 1. Compile + commit | Rules are structured, hashed, and locked in at market creation | `create_price_market`, `create_optimistic_market` |
| 2a. Auto-settle | A verified Pyth price update decides the outcome | `submit_price_evidence`, `finalize_price` |
| 2b. Optimistic | A bonded proposal becomes final if unchallenged | `propose_outcome`, `finalize_undisputed` |
| 3. Dispute → jury | Staked jurors vote with commit-reveal; majority wins | `dispute`, `register_juror`, `commit_vote`, `reveal_vote`, `tally` |
| 4. Settlement + receipt | The real outcome is executed against the market, and recorded | `execute_settlement`, viewable at `/receipt/[id]` |

---

## 3. Why no human can resolve a Verdict market, technically

This is the part that makes the promise above literally true, not just a
policy Verdict's team says it will follow.

When Verdict creates a market inside pm-AMM, it doesn't create it under a
developer's or admin's own wallet. It creates it under a **PDA**, a Program
Derived Address. A PDA is a Solana account address that has no private key at
all. Nobody, not Verdict's developers, not a hacker, not a government, can
ever "log in" as that address, because there's no key to log in with. The
*only* way to act as that address is for Verdict's own on-chain program code
to produce a signature for it programmatically, following the exact rules
written into that code.

Verdict sets this PDA, called the **resolver**, as the market's permanent
`authority` inside pm-AMM, at the moment the market is created. pm-AMM's own
code guarantees that authority can never be changed afterward. So the only
way a Verdict-created market can ever be resolved is for Verdict's own
program to decide an outcome through the stages above, and sign the final
settlement call with that key-less PDA. There is no back door, no admin
override function, and no upgrade path that bypasses this, by design.

```
                         ┌──────────────────────────┐
  creator ───tx────────▶ │   Verdict program         │
                         │                            │
                         │  Config ──┬─ bond_vault     │  admin: configure params,
                         │  (PDA)    └─ stake_vault    │  approve jurors, never
                         │                              │  resolves anything
                         │  VerdictMarket (PDA, per     │
                         │  market_id) ─── state      │
                         │   machine: Created →        │
                         │   …→ Finalized → Settled    │
                         │                              │
                         │  resolver (PDA, no key,       │
                         │  per market_id) ─────────┐   │
                         └──────────────────────────┼───┘
                                                     │ CPI, signed by
                                                     │ the resolver PDA
                                                     ▼
                         ┌──────────────────────────────┐
                         │   pm-AMM program (third-party) │
                         │   Market.authority = resolver   │
                         │   (set once, at init, never      │
                         │   changeable)                     │
                         └──────────────────────────────┘
                                                     ▲
                                                     │ Pyth price update /
                                                     │ jury vote / proposal
                         ┌──────────────────────────┴───┐
                         │  Pyth receiver  │  Jurors (staked,  │
                         │  (price path)   │  commit-reveal)   │
                         └─────────────────┴───────────────────┘
```

Verdict's own admin account exists, but it is deliberately limited to
housekeeping: configuring parameters like bond sizes and challenge-window
lengths, and approving which wallets may register as jurors. It has no
function anywhere in the codebase that can resolve a market, override an
outcome, or touch a market's funds. Full account, PDA, and state-machine
detail: [`docs/03-architecture.md`](docs/03-architecture.md).

---

## 4. What's in this repository

Verdict is a complete, working system: an on-chain program, a published
TypeScript SDK, a web app, and a separate command-line tool built against that
SDK to prove it works for outside integrators too. Every piece below is real
code that runs today, not a mockup or a plan.

### The on-chain program (`programs/verdict/`, Anchor + Rust)

18 instructions, covering every stage described above:

| Area | Instructions |
|---|---|
| Setup | `initialize_config` |
| Market creation | `create_price_market`, `create_optimistic_market` |
| Price settlement | `submit_price_evidence`, `finalize_price`, `escalate_stale` |
| Optimistic settlement | `propose_outcome`, `dispute`, `finalize_undisputed` |
| Jury | `register_juror`, `set_juror_approval`, `commit_vote`, `reveal_vote`, `tally`, `settle_vote` |
| Settlement | `execute_settlement` |
| Day 1 reference pair (kept for historical continuity, see `docs/09` D13) | `create_market`, `settle` |

Every instruction has dedicated test coverage in LiteSVM (a fast, local
Solana runtime simulator), run against the real, compiled pm-AMM binary, never
a mock or stub. See [Testing](#6-testing-how-to-verify-all-of-this-yourself)
below for how to run them yourself.

### The TypeScript SDK (`sdk/`, published as `@verdict-protocol/sdk`)

A real client library: instruction builders and account decoders for all 16
settlement/market instructions, PDA address derivation helpers, the canonical
rules-hashing scheme (so any app can hash a market's rules the exact same way
the on-chain program does), and the jury commit-reveal helper functions. Every
byte layout matches what the Rust test suite already proves against the
deployed program, because both are built from the same account structures.

It's published and installable with one command:

```bash
npm install @verdict-protocol/sdk
```

It works identically in a Node.js backend or a browser app (it uses
`@noble/hashes` and the Web Crypto API instead of Node's built-in `crypto`
module, so nothing needs polyfilling either way).

### The frontend (`app/`, Next.js)

A full web application, not a static demo page, reading and writing real
devnet state with no indexer in between (every page talks directly to Solana
RPC):

| Route | What it does |
|---|---|
| `/` | Landing page explaining the protocol |
| `/studio` | Create a market: fill out the rules, watch the hash compute live, submit a real transaction |
| `/markets` | Every Verdict market on devnet, read live from the chain |
| `/markets/[id]` | One market's live status, resolution timeline, and the action buttons relevant to its current stage (submit evidence, propose, dispute, finalize, execute settlement) |
| `/jury` | Register as a juror, stake, commit a vote (with an automatic local + downloadable salt backup), and reveal |
| `/receipt/[id]` | Recomputes a settled market's rules hash client-side against the on-chain commitment and shows the full evidence trail. Needs no connected wallet, because reading a public receipt shouldn't require one |
| `/docs` | A full integration guide for other developers wanting to build on `@verdict-protocol/sdk` |
| `/changelog` | A running log of real, verified milestones as they shipped |

### An independent integration: `verdict-cli`

To prove `@verdict-protocol/sdk` genuinely works for someone outside this
repository, not just the first-party app, there's a second, completely
separate project: a command-line tool that installs the published npm package
fresh and shares no code with this repository. It can create markets, list
every market on devnet, post a live Pyth price as settlement evidence, and
inspect any market's status, all from the terminal. See its own README in
that project for usage.

---

## 5. Repository layout

```
verdict/
  programs/verdict/     Anchor program (Rust): state, instructions, LiteSVM tests
  sdk/                   @verdict-protocol/sdk: TypeScript client (instruction builders, PDAs, hashing)
  app/                   Next.js frontend
  docs/                  Full specs: architecture, protocol spec, build plan, decisions, toolchain notes
  fixtures/              Compiled pm_amm.so and mpl_token_metadata.so binaries used by the tests
```

Everything in `programs/verdict/`, `sdk/`, and `app/` was written for Verdict.
`pm-AMM` itself is a third-party, MIT-licensed dependency used unmodified;
Verdict never forks or edits pm-AMM's on-chain code, it only calls it over CPI
(see [`docs/09-decisions-and-risks.md`](docs/09-decisions-and-risks.md)
decision D2 for why).

---

## 6. Running it yourself

### Prerequisites

- [Rust](https://www.rust-lang.org/tools/install) and the
  [Solana CLI](https://docs.solanalabs.com/cli/install) (for the on-chain
  program and its tests)
- [Anchor](https://www.anchor-lang.com/docs/installation) (the framework the
  program is built with)
- [Node.js](https://nodejs.org/) 18 or newer (for the SDK and frontend)

### 1. On-chain program tests

LiteSVM runs entirely on your own machine; it doesn't need a local validator
or any network connection.

```bash
cd programs/verdict
cargo test -p verdict -- --nocapture
```

### 2. The SDK

```bash
cd sdk
npm install
npm run build
```

### 3. The frontend

```bash
cd app
npm install
npm run dev
```

Then open `http://localhost:3000`. It connects to Solana's public devnet by
default, reading real, live market data, no setup or seeding required to
browse it.

### Deploying your own copy of the program to devnet

Once you have a funded devnet keypair (program deploys cost a small amount of
SOL):

```bash
solana program deploy target/deploy/verdict.so \
  --program-id target/deploy/verdict-keypair.json -u devnet
```

The exact toolchain setup used to build this program (platform-tools version
pinning, the precise `cargo-build-sbf` invocation, and why those specific
versions matter) is written up in full in
[`docs/10-toolchain-notes.md`](docs/10-toolchain-notes.md).

---

## 7. Testing: how to verify all of this yourself

The on-chain program has LiteSVM integration tests covering every instruction
and every documented error case (the full checklist is in
[`docs/06-testing.md`](docs/06-testing.md)), plus native unit tests for the
Pyth price-rescaling math. Run them with:

```bash
cargo test -p verdict --test day1_integration -- --nocapture
cargo test -p verdict --lib
```

(`cargo test -p verdict` on its own runs every integration test file under
`programs/verdict/tests/`.)

Nothing in the test suite uses a mocked or faked pm-AMM: the tests load the
real, compiled pm-AMM program binary and interact with it exactly as it
behaves on devnet.

---

## 8. Live on devnet right now

- **App:** [verdict-seven-phi.vercel.app](https://verdict-seven-phi.vercel.app/), deployed and publicly reachable, no local setup required to browse it.
- **Program:** [`7V8txr6QSyTcLnan1Mz3YSNgAn84NPg8sZfssTYoZjZJ`](https://explorer.solana.com/address/7V8txr6QSyTcLnan1Mz3YSNgAn84NPg8sZfssTYoZjZJ?cluster=devnet), deployed and executable on Solana devnet.
- **A real, Pyth-settled price market:** market id `9100000001`, resolved automatically from a live SOL/USD price update, outcome Yes. View it at [`/receipt/9100000001`](https://verdict-seven-phi.vercel.app/receipt/9100000001).
- **A real, jury-disputed optimistic market:** market id `9100000002`. A proposer proposed an outcome of Yes; a disputer challenged it; three real jurors registered, got approved, committed, and revealed their votes (2 No, 1 Yes); the jury's tally overturned the dishonest proposal to No. View it at [`/receipt/9100000002`](https://verdict-seven-phi.vercel.app/receipt/9100000002).

Both render fully on the live app above, or on your own machine by running it
locally against devnet (see [section 6](#6-running-it-yourself)). Every
transaction referenced by either market is a real, independently verifiable
Solana transaction on a public block explorer.

---

## 9. Design decisions, explained honestly

Every system makes trade-offs. Here are the ones that shape what Verdict does
and doesn't do today, each a deliberate choice, not an oversight:

- **Verdict resolves markets; it doesn't trade them.** A market's page links
  out to its underlying pm-AMM pool on Solana Explorer for actually buying and
  selling YES/NO shares, rather than embedding a second trading client inside
  Verdict. Verdict's job is resolution, and keeping that scope tight is what
  lets its one job be done well. See `docs/09` decision D14.
- **The jury's economic model today pays majority voters from the loser's
  bond; it does not yet additionally slash a minority voter's own stake.**
  The slashing field already exists in every juror's on-chain account; wiring
  it up is a scoped, documented next step, not a missing feature discovered
  late. See `docs/09` decisions D11/D12.
- **pm-AMM itself only supports a Yes/No outcome, with no Void/Invalid
  option.** This is a constraint of the underlying AMM Verdict integrates
  with, not something Verdict could unilaterally change without forking
  pm-AMM's code, which Verdict's own non-negotiables rule out. See `docs/09`
  decision D8.
- **Jurors are currently admin-allowlisted rather than fully permissionless.**
  This keeps the jury pool honest while the protocol is new; a
  proof-of-personhood-based open jury (for example, via World ID) is designed
  and documented as the next step once there's a larger, proven user base.

Full reasoning for every architectural choice, including ones not relevant to
a first read, is logged in
[`docs/09-decisions-and-risks.md`](docs/09-decisions-and-risks.md).

---

## 10. Security

- **Devnet only, intentionally.** pm-AMM is unaudited, and Verdict itself has
  not yet gone through a third-party audit. Do not connect a mainnet wallet
  or point real funds at this program.
- Verdict integrates with pm-AMM exclusively through CPI and never modifies
  pm-AMM's own on-chain code (`docs/09` decision D2), which keeps Verdict's
  attack surface limited to code written and tested in this repository.
- There is no admin instruction anywhere in the program that can resolve a
  market, override an outcome, or move a market's funds. The admin account's
  entire capability is configuring parameters (bond sizes, time windows) and
  approving juror applications (`docs/09` decision D9). See
  [section 3](#3-why-no-human-can-resolve-a-verdict-market-technically) above
  for exactly why that's true at the code level, not just by policy.

---

## 11. Glossary

Plain-language definitions for the technical terms used throughout this
document:

- **PDA (Program Derived Address):** a Solana account address that has no
  private key. Nothing can "sign in" as it directly; only a program's own code
  can produce a valid signature for it, and only by following that program's
  own rules. Verdict uses one as the resolver for every market, which is what
  makes "no human can resolve a market" a fact about the code, not a promise.
- **CPI (Cross-Program Invocation):** one Solana program calling an
  instruction on another program, in the same transaction, the same way a
  function in regular code can call a function from a different library.
  Verdict calls pm-AMM's instructions this way, rather than copying or
  modifying pm-AMM's own code.
- **Oracle:** a service that brings real-world data (like a price) onto a
  blockchain in a verifiable way. Verdict uses Pyth Network, which publishes
  continuously updated, cryptographically signed prices that any program can
  check on-chain.
- **Bonded proposal:** a claim backed by money. Proposing an outcome requires
  posting a bond that is forfeited if the proposal turns out to be dishonest,
  which makes false proposals costly rather than free.
- **Commit-reveal voting:** a two-step voting scheme. In the commit step,
  each juror submits a scrambled (hashed) version of their vote, hiding the
  actual choice. Only once every juror has committed does the reveal step
  begin, where each juror submits their real vote plus the secret value
  needed to prove it matches their earlier commitment. This stops jurors from
  simply copying whichever vote currently looks like it's winning.
- **Rules hash:** a fixed-length fingerprint (produced by a cryptographic hash
  function) of a market's full rules document. Anyone can take the original
  rules and recompute the exact same fingerprint, which is how a receipt page
  proves a market's rules were never altered after creation.
- **Receipt:** a public page that reconstructs, step by step, exactly why a
  specific market settled the way it did, using only data already recorded
  on-chain. No wallet connection or special access is required to view one.

---

## Credits

[pm-AMM](https://github.com/Mattdgn/pm-amm) by PREDICT, MIT-licensed, used
unmodified via CPI. Pyth Network for price feeds. Built for Solana's "Perps
and Prediction Markets" hackathon.
