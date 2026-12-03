"use client";

import { useState, useEffect, type ReactNode } from "react";
import {
  Terminal,
  Copy,
  Check,
  Zap,
  ShieldCheck,
  AlertTriangle,
  Rocket,
  Search,
  BookOpen,
  Gavel,
  FileCheck2,
  PlugZap,
} from "lucide-react";
import "@/styles/verdict-docs.css";

const sections = [
  { id: "intro", title: "Introduction", icon: <BookOpen size={14} /> },
  { id: "before", title: "Before You Start", icon: <ShieldCheck size={14} /> },
  { id: "install", title: "Installation", icon: <Terminal size={14} /> },
  { id: "connect", title: "Connect", icon: <PlugZap size={14} /> },
  { id: "create", title: "Create a Market", icon: <Rocket size={14} /> },
  { id: "settle", title: "Drive to Settlement", icon: <Zap size={14} /> },
  { id: "receipt", title: "Receipt", icon: <FileCheck2 size={14} /> },
  { id: "jury", title: "Being a Juror", icon: <Gavel size={14} /> },
  { id: "troubleshooting", title: "Troubleshooting", icon: <Search size={14} /> },
];

export function DocsContent() {
  const [activeSection, setActiveSection] = useState("intro");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const scrollToSection = (id: string) => {
    setActiveSection(id);
    const element = document.getElementById(id);
    if (element) element.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  useEffect(() => {
    const handleScroll = () => {
      const scrollPosition = window.scrollY + 200;
      for (const section of sections) {
        const element = document.getElementById(section.id);
        if (
          element &&
          element.offsetTop <= scrollPosition &&
          element.offsetTop + element.offsetHeight > scrollPosition
        ) {
          setActiveSection(section.id);
        }
      }
    };
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const ic = (text: string) => (
    <code
      style={{
        background: "rgba(255,255,255,0.08)",
        padding: "2px 6px",
        borderRadius: 4,
        fontSize: "0.88em",
        fontFamily: "Fira Code, monospace",
        color: "#c084fc",
      }}
    >
      {text}
    </code>
  );

  const CopyBtn = ({ text, id }: { text: string; id: string }) => (
    <button onClick={() => copyToClipboard(text, id)} className="vd-copy-btn" title="Copy">
      {copiedId === id ? <Check size={15} /> : <Copy size={15} />}
    </button>
  );

  const CodeBlock = ({
    lang = "ts",
    children,
    copyText,
    copyId,
  }: {
    lang?: string;
    children: ReactNode;
    copyText?: string;
    copyId?: string;
  }) => (
    <div className="vd-docs-code-block">
      <div className="vd-docs-code-header">
        <div className="vd-window-controls">
          <div className="vd-window-dot" style={{ background: "#ef4444" }} />
          <div className="vd-window-dot" style={{ background: "#eab308" }} />
          <div className="vd-window-dot" style={{ background: "#22c55e" }} />
        </div>
        <div className="vd-docs-code-lang">{lang}</div>
      </div>
      <div className="vd-docs-code-content">
        {children}
        {copyText && copyId && <CopyBtn text={copyText} id={copyId} />}
      </div>
    </div>
  );

  const MiniCard = ({ title, cmd, copyId }: { title: string; cmd: string; copyId: string }) => (
    <div className="vd-docs-card">
      <div className="vd-docs-card-title">{title}</div>
      <div className="vd-docs-card-code">
        <span>{cmd}</span>
        <CopyBtn text={cmd} id={copyId} />
      </div>
    </div>
  );

  const Note = ({
    color = "#818cf8",
    icon,
    title,
    children,
  }: {
    color?: string;
    icon?: ReactNode;
    title: string;
    children: ReactNode;
  }) => (
    <div className="vd-docs-callout" style={{ borderColor: color }}>
      <h3 style={{ color }}>
        {icon} {title}
      </h3>
      <div style={{ color: "var(--vd-text-muted)", marginTop: "0.75rem", lineHeight: 1.6 }}>{children}</div>
    </div>
  );

  const Warning = ({ title, children }: { title: string; children: ReactNode }) => (
    <div className="vd-docs-warning">
      <AlertTriangle size={22} style={{ flexShrink: 0 }} />
      <div>
        <strong>{title}</strong>
        {children}
      </div>
    </div>
  );

  return (
    <div className="vd-docs-layout">
      <div className="vd-docs-container">
        <aside className="vd-docs-sidebar">
          <div className="vd-docs-nav-title">Documentation</div>
          <nav>
            {sections.map((s) => (
              <button
                key={s.id}
                onClick={() => scrollToSection(s.id)}
                className={`vd-docs-nav-item ${activeSection === s.id ? "vd-active" : ""}`}
                style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}
              >
                {s.icon} {s.title}
              </button>
            ))}
          </nav>
        </aside>

        <main className="vd-docs-main">
          {/* INTRODUCTION */}
          <section id="intro" className="vd-docs-section">
            <h1 className="vd-docs-title vd-text-gradient">Integrate Verdict</h1>
            <p className="vd-docs-subtitle">
              Any Solana program with an authority-based resolve function can
              plug in the same way pm-AMM does. This page is everything you
              need to create, watch, and settle a market from{" "}
              {ic("@verdict-protocol/sdk")} — no Anchor IDL client, just a thin
              wrapper over real transactions.
            </p>
            <Note icon={<Zap size={18} />} title="What Verdict solves">
              Someone has to decide, once a question&apos;s deadline passes,
              whether the answer was YES or NO. That&apos;s usually a single
              admin account, which means they could get it wrong, get bribed,
              or disappear. Verdict replaces that one person with rules
              written down in advance — enforced by the program, not trusted
              to a key.
            </Note>

            <div style={{ overflowX: "auto", marginTop: "1.5rem" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.88rem" }}>
                <thead>
                  <tr style={{ borderBottom: "1px solid var(--vd-border-color)" }}>
                    <th style={{ padding: "0.6rem 1rem", textAlign: "left", color: "var(--vd-brand-light)" }}>
                      Method
                    </th>
                    <th style={{ padding: "0.6rem 1rem", textAlign: "left", color: "var(--vd-text-muted)" }}>
                      Description
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    ["createPriceMarket()", "Create a market that settles itself from Pyth"],
                    ["createOptimisticMarket()", "Create a market that settles from a bonded proposal"],
                    ["submitPriceEvidence()", "Post a Pyth price update toward settlement"],
                    ["escalateStale()", "Send a stale price market down the dispute path"],
                    ["proposeOutcome() / dispute()", "The optimistic propose → challenge flow"],
                    ["registerJuror() / commitVote() / revealVote()", "Jury commit-reveal voting"],
                    ["settle()", "CPIs pm_amm::resolve_market once Finalized"],
                    ["getMarket() / getReceipt()", "Read-only, no wallet required"],
                  ].map(([cmd, desc]) => (
                    <tr key={cmd} style={{ borderBottom: "1px solid rgba(255,255,255,0.05)" }}>
                      <td
                        style={{
                          padding: "0.6rem 1rem",
                          fontFamily: "Fira Code, monospace",
                          color: "#4ade80",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {cmd}
                      </td>
                      <td style={{ padding: "0.6rem 1rem", color: "var(--vd-text-muted)" }}>{desc}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* BEFORE YOU START */}
          <section id="before" className="vd-docs-section">
            <h2 className="vd-docs-heading">
              <span className="vd-docs-icon-box">
                <ShieldCheck size={22} />
              </span>
              Before You Start
            </h2>
            <div className="vd-docs-grid">
              <div className="vd-docs-card">
                <div style={{ fontWeight: 600, color: "white", marginBottom: "0.4rem", fontSize: "0.9rem" }}>
                  Devnet only
                </div>
                <div style={{ color: "var(--vd-text-muted)", fontSize: "0.88rem" }}>
                  Point everything at {ic("https://api.devnet.solana.com")}. The
                  on-chain program is unaudited — don&apos;t use mainnet.
                </div>
              </div>
              <div className="vd-docs-card">
                <div style={{ fontWeight: 600, color: "white", marginBottom: "0.4rem", fontSize: "0.9rem" }}>
                  A funded devnet wallet
                </div>
                <div style={{ color: "var(--vd-text-muted)", fontSize: "0.88rem" }}>
                  For whichever account signs each call. Airdrop with{" "}
                  {ic("solana airdrop 1 <pubkey> -u devnet")}.
                </div>
              </div>
              <div className="vd-docs-card">
                <div style={{ fontWeight: 600, color: "white", marginBottom: "0.4rem", fontSize: "0.9rem" }}>
                  pm-AMM&apos;s devnet mock USDC
                </div>
                <div style={{ color: "var(--vd-text-muted)", fontSize: "0.88rem" }}>
                  As collateral — {ic("MOCK_USDC_MINT_DEVNET")}, exported by
                  the SDK — unless you use your own 6-decimal mint.
                </div>
              </div>
              <div className="vd-docs-card">
                <div style={{ fontWeight: 600, color: "white", marginBottom: "0.4rem", fontSize: "0.9rem" }}>
                  Nothing to deploy
                </div>
                <div style={{ color: "var(--vd-text-muted)", fontSize: "0.88rem" }}>
                  You call the already-deployed Verdict program over CPI to
                  the already-deployed pm-AMM. No Rust, no Anchor, no build.
                </div>
              </div>
            </div>

            <Note icon={<ShieldCheck size={16} />} title="No sign-in, no API key, no account">
              Unlike RPC infra (Helius, Alchemy) that gates usage behind an
              API key, Verdict has no centralized service to authenticate
              against — just a program deployed on-chain that anyone can call
              directly. Connecting your wallet is the only authentication
              Verdict has: the signature on each transaction is both your
              identity and your authorization, in one step.
            </Note>
          </section>

          {/* INSTALLATION */}
          <section id="install" className="vd-docs-section">
            <h2 className="vd-docs-heading">
              <span className="vd-docs-icon-box">
                <Terminal size={22} />
              </span>
              Installation
            </h2>
            <p className="vd-docs-text">
              Published and public on npm — one command, nothing to build:
            </p>
            <CodeBlock lang="bash" copyText="npm install @verdict-protocol/sdk" copyId="inst-main">
              <span style={{ color: "#a855f7" }}>npm</span> install{" "}
              <span style={{ color: "#4ade80" }}>@verdict-protocol/sdk</span>
            </CodeBlock>
            <p className="vd-docs-text">
              Works the same in a Node script and in a bundled browser app
              (Next.js, Vite, whatever) — it uses {ic("@noble/hashes")} and
              Web Crypto instead of {ic("node:crypto")}, so nothing needs
              polyfilling.
            </p>
          </section>

          {/* CONNECT */}
          <section id="connect" className="vd-docs-section">
            <h2 className="vd-docs-heading">
              <span className="vd-docs-icon-box" style={{ color: "#22d3ee", background: "rgba(34,211,238,0.1)" }}>
                <PlugZap size={22} />
              </span>
              Connect
            </h2>
            <p className="vd-docs-text">
              {ic("Verdict")} wraps a {ic("Connection")} and anything that can
              sign a transaction — a wallet-adapter wallet, a {ic("Keypair")}
              -backed signer, whatever you already have.
            </p>
            <CodeBlock
              copyText={`import { Connection } from "@solana/web3.js";\nimport { Verdict } from "@verdict-protocol/sdk";\n\nconst verdict = new Verdict(\n  new Connection("https://api.devnet.solana.com", "confirmed"),\n  wallet, // { publicKey, signTransaction }\n);`}
              copyId="connect"
            >
              <div style={{ color: "#666" }}>import {"{"} Connection {"}"} from &quot;@solana/web3.js&quot;;</div>
              <div style={{ color: "#666", marginBottom: "0.75rem" }}>
                import {"{"} Verdict {"}"} from &quot;@verdict-protocol/sdk&quot;;
              </div>
              <div style={{ color: "white" }}>
                <span style={{ color: "#eab308" }}>const</span> verdict ={" "}
                <span style={{ color: "#3b82f6" }}>new Verdict</span>(
              </div>
              <div style={{ color: "white", paddingLeft: "1.5rem" }}>
                <span style={{ color: "#3b82f6" }}>new Connection</span>(
                <span style={{ color: "#4ade80" }}>&quot;https://api.devnet.solana.com&quot;</span>,{" "}
                <span style={{ color: "#4ade80" }}>&quot;confirmed&quot;</span>),
              </div>
              <div style={{ color: "white", paddingLeft: "1.5rem" }}>
                wallet, <span style={{ color: "#666" }}>// {"{"} publicKey, signTransaction {"}"}</span>
              </div>
              <div style={{ color: "white" }}>);</div>
            </CodeBlock>
          </section>

          {/* CREATE A MARKET */}
          <section id="create" className="vd-docs-section">
            <h2 className="vd-docs-heading">
              <span className="vd-docs-icon-box" style={{ color: "#fbbf24", background: "rgba(251,191,36,0.1)" }}>
                <Rocket size={22} />
              </span>
              Create a Market
            </h2>
            <p className="vd-docs-text">
              Two kinds. A <strong>price market</strong> settles itself from
              Pyth once it expires. An <strong>optimistic market</strong>{" "}
              settles from a bonded proposal, with a dispute path to a jury.
            </p>
            <p className="vd-docs-text">
              First, lock in the rules — a hash of whatever you&apos;re
              committing to being unable to change later:
            </p>
            <CodeBlock copyText={`import { rulesHash } from "@verdict-protocol/sdk";`} copyId="create-hash">
              <div style={{ color: "#666" }}>import {"{"} rulesHash {"}"} from &quot;@verdict-protocol/sdk&quot;;</div>
              <br />
              <div style={{ color: "white" }}>
                <span style={{ color: "#eab308" }}>const</span> rules = {"{"}
              </div>
              <div style={{ color: "white", paddingLeft: "1.5rem" }}>
                question: <span style={{ color: "#4ade80" }}>&quot;Will SOL be above $200 tomorrow?&quot;</span>,
              </div>
              <div style={{ color: "white", paddingLeft: "1.5rem" }}>
                comparator: <span style={{ color: "#4ade80" }}>&quot;gt&quot;</span>, threshold:{" "}
                <span style={{ color: "#4ade80" }}>&quot;20000&quot;</span>, ...
              </div>
              <div style={{ color: "white" }}>{"}"};</div>
              <br />
              <div style={{ color: "white" }}>
                <span style={{ color: "#eab308" }}>const</span> hash = <span style={{ color: "#3b82f6" }}>rulesHash</span>(rules);
              </div>
            </CodeBlock>

            <CodeBlock
              copyText={`const { marketId } = await verdict.createPriceMarket({ ... });`}
              copyId="create-price"
            >
              <div style={{ color: "white" }}>
                <span style={{ color: "#eab308" }}>const</span> {"{"} marketId {"}"} ={" "}
                <span style={{ color: "#eab308" }}>await</span> verdict.
                <span style={{ color: "#3b82f6" }}>createPriceMarket</span>({"{"}
              </div>
              <div style={{ color: "white", paddingLeft: "1.5rem" }}>
                creator: wallet.publicKey, collateralMint: MOCK_USDC_MINT_DEVNET,
              </div>
              <div style={{ color: "white", paddingLeft: "1.5rem" }}>
                feedId: SOL_USD_FEED_ID, comparator: <span style={{ color: "#4ade80" }}>&quot;gt&quot;</span>, threshold: 20000n,
              </div>
              <div style={{ color: "white", paddingLeft: "1.5rem" }}>rulesHash: hash, ...</div>
              <div style={{ color: "white" }}>{"}"});</div>
            </CodeBlock>

            <Note icon={<Rocket size={16} />} title="Or, for a question nothing can price">
              Use {ic("createOptimisticMarket({ creator, collateralMint, endTs, name, rulesHash, resolverRentLamports })")}{" "}
              instead — same return shape, different settlement path below.
            </Note>
          </section>

          {/* DRIVE TO SETTLEMENT */}
          <section id="settle" className="vd-docs-section">
            <h2 className="vd-docs-heading">
              <span className="vd-docs-icon-box" style={{ color: "#4ade80", background: "rgba(74,222,128,0.1)" }}>
                <Zap size={22} />
              </span>
              Drive to Settlement
            </h2>
            <p className="vd-docs-text">Price path — usually nobody needs to call anything:</p>
            <CodeBlock copyText="await verdict.submitPriceEvidence(submitter, marketId, priceUpdateAccount); await verdict.finalizePrice(marketId); await verdict.settle(marketId);" copyId="settle-price">
              <div style={{ color: "white" }}>
                <span style={{ color: "#eab308" }}>await</span> verdict.submitPriceEvidence(submitter, marketId, priceUpdateAccount);
              </div>
              <div style={{ color: "#666" }}># after the challenge window, permissionless:</div>
              <div style={{ color: "white" }}>
                <span style={{ color: "#eab308" }}>await</span> verdict.finalizePrice(marketId);
              </div>
              <div style={{ color: "white" }}>
                <span style={{ color: "#eab308" }}>await</span> verdict.settle(marketId);
              </div>
            </CodeBlock>

            <p className="vd-docs-text">Optimistic path — proposal, then a dispute if someone disagrees:</p>
            <CodeBlock copyText='await verdict.proposeOutcome(proposer, marketId, "yes", bondMint);' copyId="settle-opt">
              <div style={{ color: "white" }}>
                <span style={{ color: "#eab308" }}>await</span> verdict.proposeOutcome(proposer, marketId,{" "}
                <span style={{ color: "#4ade80" }}>&quot;yes&quot;</span>, bondMint);
              </div>
              <div style={{ color: "#666" }}># nobody disagreed? permissionless:</div>
              <div style={{ color: "white" }}>
                <span style={{ color: "#eab308" }}>await</span> verdict.finalizeUndisputed(marketId, proposer, bondMint);
              </div>
              <div style={{ color: "#666" }}># somebody did instead:</div>
              <div style={{ color: "white" }}>
                <span style={{ color: "#eab308" }}>await</span> verdict.dispute(disputer, marketId, bondMint);
              </div>
              <div style={{ color: "#666" }}>// ...jurors commitVote/revealVote, then anyone calls:</div>
              <div style={{ color: "white" }}>
                <span style={{ color: "#eab308" }}>await</span> verdict.tally(marketId, proposer, disputer, bondMint);
              </div>
            </CodeBlock>

            <Note icon={<Zap size={16} />} title="Keeping things moving">
              If a price market&apos;s deadline passes and nobody ever posts a
              price, anyone can call {ic("verdict.escalateStale(marketId)")}{" "}
              to send it down the dispute path instead, so it still resolves.
            </Note>
          </section>

          {/* RECEIPT */}
          <section id="receipt" className="vd-docs-section">
            <h2 className="vd-docs-heading">
              <span className="vd-docs-icon-box" style={{ color: "#60a5fa", background: "rgba(96,165,250,0.1)" }}>
                <FileCheck2 size={22} />
              </span>
              Receipt
            </h2>
            <p className="vd-docs-text">
              Anyone can check how and why a market settled, with no wallet
              and no transaction required:
            </p>
            <CodeBlock copyText="const receipt = await verdict.getReceipt(marketId);" copyId="receipt">
              <div style={{ color: "white" }}>
                <span style={{ color: "#eab308" }}>const</span> receipt ={" "}
                <span style={{ color: "#eab308" }}>await</span> verdict.getReceipt(marketId);
              </div>
            </CodeBlock>
            <p className="vd-docs-text">
              It carries the rules hash, the evidence (price, or vote tally),
              and the final answer — everything needed to independently check
              the market was resolved correctly.
            </p>
          </section>

          {/* JURY */}
          <section id="jury" className="vd-docs-section">
            <h2 className="vd-docs-heading">
              <span className="vd-docs-icon-box" style={{ color: "#a78bfa", background: "rgba(167,139,250,0.1)" }}>
                <Gavel size={22} />
              </span>
              Being a Juror
            </h2>
            <p className="vd-docs-text">
              Jurors stake tokens for the right to vote on disputed markets,
              and vote in two steps — commit, then reveal — so nobody can
              copy the leading answer at the last second.
            </p>
            <CodeBlock
              copyText={`const salt = generateSalt();\nconst commitment = computeCommitment(marketId, "yes", salt, authority);\nawait verdict.commitVote(authority, marketId, commitment);`}
              copyId="jury"
            >
              <div style={{ color: "white" }}>
                <span style={{ color: "#eab308" }}>await</span> verdict.registerJuror(authority, stakeAmount, bondMint);
              </div>
              <div style={{ color: "#666" }}># admin approves you — this MVP uses an allowlist</div>
              <br />
              <div style={{ color: "white" }}>
                <span style={{ color: "#eab308" }}>const</span> salt = generateSalt(); <span style={{ color: "#666" }}>// save this!</span>
              </div>
              <div style={{ color: "white" }}>
                <span style={{ color: "#eab308" }}>const</span> commitment = computeCommitment(marketId,{" "}
                <span style={{ color: "#4ade80" }}>&quot;yes&quot;</span>, salt, authority);
              </div>
              <div style={{ color: "white" }}>
                <span style={{ color: "#eab308" }}>await</span> verdict.commitVote(authority, marketId, commitment);
              </div>
              <br />
              <div style={{ color: "white" }}>
                <span style={{ color: "#eab308" }}>await</span> verdict.revealVote(authority, marketId,{" "}
                <span style={{ color: "#4ade80" }}>&quot;yes&quot;</span>, salt);
              </div>
              <div style={{ color: "white" }}>
                <span style={{ color: "#eab308" }}>await</span> verdict.settleVote(authority, marketId, bondMint);
              </div>
            </CodeBlock>
            <Warning title="If you lose the salt, you can't reveal your vote.">
              <br />
              Write it down somewhere safe the moment you generate it.
            </Warning>
          </section>

          {/* TROUBLESHOOTING */}
          <section id="troubleshooting" className="vd-docs-section">
            <h2 className="vd-docs-heading">
              <span className="vd-docs-icon-box" style={{ color: "#ef4444", background: "rgba(239,68,68,0.1)" }}>
                <Search size={22} />
              </span>
              Troubleshooting
            </h2>

            <div className="vd-docs-grid">
              <MiniCard title="Unfunded signer" cmd="solana airdrop 1 <pubkey> -u devnet" copyId="ts-airdrop" />
              <MiniCard title="Check cluster" cmd="solana config set --url devnet" copyId="ts-cluster" />
              <MiniCard title="Check market status" cmd="await verdict.getMarket(marketId)" copyId="ts-status" />
              <MiniCard title="Jury allowlist" cmd="setJurorApproval() required first" copyId="ts-jury" />
            </div>

            <Note icon={<ShieldCheck size={16} />} title="Revealed vote doesn't match the commit" color="#60a5fa">
              {ic("revealVote")} recomputes {ic("computeCommitment(marketId, choice, salt, juror)")} and checks
              it against what you committed. Save the exact salt{" "}
              {ic("generateSalt()")} returned — losing it means you can&apos;t reveal.
            </Note>
          </section>
        </main>
      </div>
    </div>
  );
}
