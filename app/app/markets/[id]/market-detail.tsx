"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { PublicKey } from "@solana/web3.js";
import { useWallet } from "@solana/wallet-adapter-react";
import type { Config, VerdictMarket } from "@verdict-protocol/sdk";
import { Input } from "@/components/ui/input";
import { WalletButton } from "@/components/wallet-button";
import { fetchConfig, readOnlyVerdictClient } from "@/lib/verdict-client";
import { useVerdict } from "@/lib/use-verdict";

const STAGES = ["created", "priceProposed", "proposed", "voting", "revealing", "finalized", "settled"] as const;

function stageIndex(status: VerdictMarket["status"]): number {
  return STAGES.indexOf(status);
}

function fmtTs(ts: bigint): string {
  if (ts === 0n) return "—";
  return new Date(Number(ts) * 1000).toLocaleString();
}

function explorerLink(address: PublicKey): string {
  return `https://explorer.solana.com/address/${address.toBase58()}?cluster=devnet`;
}

export function MarketDetail({ marketId }: { marketId: bigint }) {
  const { connected } = useWallet();
  const verdict = useVerdict();
  const [market, setMarket] = useState<VerdictMarket | null>(null);
  const [config, setConfig] = useState<Config | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [lastTx, setLastTx] = useState<string | null>(null);
  const [priceUpdateInput, setPriceUpdateInput] = useState("");

  const client = readOnlyVerdictClient();

  const refresh = useCallback(async () => {
    try {
      const [m, cfg] = await Promise.all([
        client.getMarket(marketId),
        fetchConfig(client.connection),
      ]);
      setMarket(m);
      setConfig(cfg);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [marketId]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  async function run(label: string, fn: () => Promise<string>) {
    setBusy(label);
    setError(null);
    try {
      const sig = await fn();
      setLastTx(sig);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  if (loading) return <p style={{ color: "var(--vd-text-muted)", fontSize: "0.9rem" }}>Loading…</p>;
  if (error && !market) {
    return <p className="vd-docs-warning">Couldn&apos;t reach devnet: {error}</p>;
  }
  if (!market) {
    return (
      <div className="vd-docs-card">
        <p style={{ color: "var(--vd-text-muted)", fontSize: "0.9rem" }}>
          Market #{marketId.toString()} doesn&apos;t exist on devnet in this environment.
        </p>
      </div>
    );
  }

  const current = stageIndex(market.status);
  const now = BigInt(Math.floor(Date.now() / 1000));
  const phaseOpen = now < market.phaseDeadline;

  return (
    <div style={{ display: "grid", gap: "2.5rem", gridTemplateColumns: "2fr 1fr" }}>
      <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem", minWidth: 0 }}>
        <div>
          <p className="vd-section-label">Resolution timeline</p>
          <ol style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", padding: 0, listStyle: "none" }}>
            {STAGES.map((s, i) => (
              <li
                key={s}
                className={`vd-stage-chip ${
                  i < current ? "vd-stage-done" : i === current ? "vd-stage-current" : "vd-stage-upcoming"
                }`}
              >
                {s}
              </li>
            ))}
          </ol>
        </div>

        <div className="vd-docs-card">
          <p className="vd-section-label">Trade</p>
          <p style={{ fontSize: "0.85rem", color: "var(--vd-text-muted)" }}>
            Verdict only resolves this market — trading YES/NO happens on the
            underlying pm-AMM market itself, via its own swap instruction.
          </p>
          <a
            href={explorerLink(market.pmMarket)}
            target="_blank"
            rel="noopener noreferrer"
            style={{ display: "inline-block", marginTop: "0.75rem", fontSize: "0.85rem", color: "var(--vd-brand-light)", textDecoration: "underline" }}
          >
            View pm-AMM market on Explorer ↗
          </a>
        </div>

        <div className="vd-docs-card">
          <p className="vd-section-label">Actions</p>

          {!connected ? (
            <div style={{ marginTop: "0.5rem", display: "flex", alignItems: "center", gap: "0.75rem", flexWrap: "wrap" }}>
              <p style={{ fontSize: "0.85rem", color: "var(--vd-text-muted)" }}>Connect a wallet to act on this market.</p>
              <WalletButton />
            </div>
          ) : (
            <div style={{ marginTop: "0.5rem", display: "flex", flexDirection: "column", gap: "0.75rem" }}>
              {market.status === "created" && market.kind === "price" && !market.escalated && (
                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-end", gap: "0.5rem" }}>
                  <div style={{ flex: 1, minWidth: "220px" }}>
                    <label style={{ fontSize: "0.78rem", color: "var(--vd-text-muted)", display: "block", marginBottom: "0.3rem" }}>
                      Pyth PriceUpdateV2 account (devnet)
                    </label>
                    <Input
                      className="vd-input"
                      value={priceUpdateInput}
                      onChange={(e) => setPriceUpdateInput(e.target.value)}
                      placeholder="base58 pubkey"
                    />
                  </div>
                  <button
                    type="button"
                    className="vd-btn vd-btn-primary"
                    disabled={busy !== null || !priceUpdateInput}
                    onClick={() =>
                      verdict &&
                      run("submit evidence", () =>
                        verdict.submitPriceEvidence(
                          verdict.wallet.publicKey,
                          marketId,
                          new PublicKey(priceUpdateInput),
                        ),
                      )
                    }
                  >
                    Submit price evidence
                  </button>
                </div>
              )}

              {market.status === "priceProposed" && (
                <button
                  type="button"
                  className="vd-btn vd-btn-primary"
                  disabled={busy !== null || phaseOpen}
                  onClick={() => verdict && run("finalize price", () => verdict.finalizePrice(marketId))}
                >
                  {phaseOpen ? `Challenge window open until ${fmtTs(market.phaseDeadline)}` : "Finalize price"}
                </button>
              )}

              {market.status === "created" && (market.kind === "optimistic" || market.escalated) && config && (
                <div style={{ display: "flex", gap: "0.5rem" }}>
                  <button
                    type="button"
                    className="vd-btn vd-btn-primary"
                    disabled={busy !== null}
                    onClick={() =>
                      verdict &&
                      run("propose YES", () =>
                        verdict.proposeOutcome(verdict.wallet.publicKey, marketId, "yes", config.bondMint),
                      )
                    }
                  >
                    Propose YES
                  </button>
                  <button
                    type="button"
                    className="vd-btn vd-btn-secondary"
                    disabled={busy !== null}
                    onClick={() =>
                      verdict &&
                      run("propose NO", () =>
                        verdict.proposeOutcome(verdict.wallet.publicKey, marketId, "no", config.bondMint),
                      )
                    }
                  >
                    Propose NO
                  </button>
                </div>
              )}

              {market.status === "created" &&
                market.kind === "price" &&
                !market.escalated &&
                now > market.endTs + market.maxDelaySecs && (
                  <button
                    type="button"
                    className="vd-btn vd-btn-primary"
                    disabled={busy !== null}
                    onClick={() => verdict && run("escalate", () => verdict.escalateStale(marketId))}
                  >
                    Escalate stale price market
                  </button>
                )}

              {market.status === "proposed" && config && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
                  <button
                    type="button"
                    className="vd-btn vd-btn-primary"
                    disabled={busy !== null || !phaseOpen}
                    onClick={() =>
                      verdict &&
                      run("dispute", () => verdict.dispute(verdict.wallet.publicKey, marketId, config.bondMint))
                    }
                  >
                    {phaseOpen ? "Dispute" : "Challenge window closed"}
                  </button>
                  <button
                    type="button"
                    className="vd-btn vd-btn-secondary"
                    disabled={busy !== null || phaseOpen}
                    onClick={() =>
                      verdict &&
                      run("finalize undisputed", () =>
                        verdict.finalizeUndisputed(marketId, market.proposer, config.bondMint),
                      )
                    }
                  >
                    Finalize undisputed
                  </button>
                </div>
              )}

              {(market.status === "voting" || market.status === "revealing") && (
                <p style={{ fontSize: "0.85rem", color: "var(--vd-text-muted)" }}>
                  In jury voting — see the{" "}
                  <Link href="/jury" style={{ color: "var(--vd-brand-light)", textDecoration: "underline" }}>
                    Jury
                  </Link>{" "}
                  page.
                </p>
              )}

              {market.status === "finalized" && (
                <button
                  type="button"
                  className="vd-btn vd-btn-primary"
                  disabled={busy !== null}
                  onClick={() => verdict && run("execute settlement", () => verdict.settle(marketId))}
                >
                  Execute settlement
                </button>
              )}

              {market.status === "settled" && (
                <Link
                  href={`/receipt/${marketId}`}
                  style={{ fontSize: "0.85rem", color: "var(--vd-brand-light)", textDecoration: "underline" }}
                >
                  View receipt →
                </Link>
              )}
            </div>
          )}

          {busy && <p style={{ marginTop: "0.75rem", fontSize: "0.85rem", color: "var(--vd-text-muted)" }}>Sending {busy}…</p>}
          {error && <p style={{ marginTop: "0.75rem", fontSize: "0.85rem", color: "#f87171" }}>{error}</p>}
          {lastTx && (
            <a
              href={`https://explorer.solana.com/tx/${lastTx}?cluster=devnet`}
              target="_blank"
              rel="noopener noreferrer"
              style={{ display: "block", marginTop: "0.75rem", fontSize: "0.85rem", color: "var(--vd-brand-light)", textDecoration: "underline" }}
            >
              View last transaction ↗
            </a>
          )}
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
        <div className="vd-docs-card">
          <p className="vd-section-label">Market</p>
          <dl className="vd-dl">
            <dt>Kind</dt>
            <dd>{market.kind}{market.escalated ? " (escalated)" : ""}</dd>
            <dt>Status</dt>
            <dd>{market.status}</dd>
            <dt>End</dt>
            <dd>{fmtTs(market.endTs)}</dd>
            {market.kind === "price" && (
              <>
                <dt>Comparator</dt>
                <dd>{market.comparator} {market.threshold.toString()} (×10^{market.thresholdExpo})</dd>
              </>
            )}
            <dt>Rules hash</dt>
            <dd style={{ wordBreak: "break-all", fontFamily: "Fira Code, monospace", fontSize: "0.72rem" }}>
              {market.rulesHash.toString("hex")}
            </dd>
          </dl>
          <a
            href={explorerLink(market.pmMarket)}
            target="_blank"
            rel="noopener noreferrer"
            style={{ display: "block", marginTop: "0.75rem", fontSize: "0.78rem", color: "var(--vd-text-muted)", textDecoration: "underline" }}
          >
            Explorer ↗
          </a>
        </div>
      </div>
    </div>
  );
}
