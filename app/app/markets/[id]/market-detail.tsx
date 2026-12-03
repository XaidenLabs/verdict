"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { PublicKey } from "@solana/web3.js";
import { useWallet } from "@solana/wallet-adapter-react";
import type { Config, VerdictMarket } from "@verdict-protocol/sdk";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { WalletButton } from "@/components/wallet-button";
import { fetchConfig, readOnlyVerdictClient } from "@/lib/verdict-client";
import { useVerdict } from "@/lib/use-verdict";

const STAGES = ["created", "priceProposed", "proposed", "voting", "revealing", "finalized", "settled"] as const;

function stageIndex(status: VerdictMarket["status"]): number {
  return STAGES.indexOf(status);
}

function fmtTs(ts: bigint): string {
  if (ts === 0n) return "Not yet";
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

  if (loading) return <p className="text-sm text-muted-foreground">Loading…</p>;
  if (error && !market) {
    return (
      <p className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
        Couldn&apos;t reach devnet: {error}
      </p>
    );
  }
  if (!market) {
    return (
      <Card>
        <CardContent className="pt-6 text-sm text-muted-foreground">
          Market #{marketId.toString()} doesn&apos;t exist on devnet in this environment.
        </CardContent>
      </Card>
    );
  }

  const current = stageIndex(market.status);
  const now = BigInt(Math.floor(Date.now() / 1000));
  const phaseOpen = now < market.phaseDeadline;

  return (
    <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
      <div className="flex flex-col gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Resolution timeline</CardTitle>
          </CardHeader>
          <CardContent>
            <ol className="flex flex-wrap gap-2">
              {STAGES.map((s, i) => (
                <li key={s}>
                  <Badge variant={i < current ? "secondary" : i === current ? "default" : "outline"}>
                    {s}
                  </Badge>
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Trade</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <p className="text-sm text-muted-foreground">
              Verdict only resolves this market - trading YES/NO happens on the
              underlying pm-AMM market itself, via its own swap instruction.
            </p>
            <a
              href={explorerLink(market.pmMarket)}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm text-primary underline-offset-4 hover:underline"
            >
              View pm-AMM market on Explorer ↗
            </a>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Actions</CardTitle>
          </CardHeader>
          <CardContent>
            {!connected ? (
              <div className="flex items-center gap-3">
                <p className="text-sm text-muted-foreground">Connect a wallet to act on this market.</p>
                <WalletButton />
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {market.status === "created" && market.kind === "price" && !market.escalated && (
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                    <div className="flex-1">
                      <label className="text-xs text-muted-foreground">
                        Pyth PriceUpdateV2 account (devnet)
                      </label>
                      <Input
                        value={priceUpdateInput}
                        onChange={(e) => setPriceUpdateInput(e.target.value)}
                        placeholder="base58 pubkey"
                      />
                    </div>
                    <Button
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
                    </Button>
                  </div>
                )}

                {market.status === "priceProposed" && (
                  <Button
                    disabled={busy !== null || phaseOpen}
                    onClick={() => verdict && run("finalize price", () => verdict.finalizePrice(marketId))}
                  >
                    {phaseOpen ? `Challenge window open until ${fmtTs(market.phaseDeadline)}` : "Finalize price"}
                  </Button>
                )}

                {market.status === "created" && (market.kind === "optimistic" || market.escalated) && config && (
                  <div className="flex gap-2">
                    <Button
                      disabled={busy !== null}
                      onClick={() =>
                        verdict &&
                        run("propose YES", () =>
                          verdict.proposeOutcome(verdict.wallet.publicKey, marketId, "yes", config.bondMint),
                        )
                      }
                    >
                      Propose YES
                    </Button>
                    <Button
                      variant="outline"
                      disabled={busy !== null}
                      onClick={() =>
                        verdict &&
                        run("propose NO", () =>
                          verdict.proposeOutcome(verdict.wallet.publicKey, marketId, "no", config.bondMint),
                        )
                      }
                    >
                      Propose NO
                    </Button>
                  </div>
                )}

                {market.status === "created" &&
                  market.kind === "price" &&
                  !market.escalated &&
                  now > market.endTs + market.maxDelaySecs && (
                    <Button
                      disabled={busy !== null}
                      onClick={() => verdict && run("escalate", () => verdict.escalateStale(marketId))}
                    >
                      Escalate stale price market
                    </Button>
                  )}

                {market.status === "proposed" && config && (
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Button
                      disabled={busy !== null || !phaseOpen}
                      onClick={() =>
                        verdict &&
                        run("dispute", () => verdict.dispute(verdict.wallet.publicKey, marketId, config.bondMint))
                      }
                    >
                      {phaseOpen ? "Dispute" : "Challenge window closed"}
                    </Button>
                    <Button
                      variant="outline"
                      disabled={busy !== null || phaseOpen}
                      onClick={() =>
                        verdict &&
                        run("finalize undisputed", () =>
                          verdict.finalizeUndisputed(marketId, market.proposer, config.bondMint),
                        )
                      }
                    >
                      Finalize undisputed
                    </Button>
                  </div>
                )}

                {(market.status === "voting" || market.status === "revealing") && (
                  <p className="text-sm text-muted-foreground">
                    In jury voting - see the{" "}
                    <Link href="/jury" className="underline">
                      Jury
                    </Link>{" "}
                    page.
                  </p>
                )}

                {market.status === "finalized" && (
                  <Button
                    disabled={busy !== null}
                    onClick={() =>
                      verdict &&
                      run("execute settlement", () => verdict.settle(marketId))
                    }
                  >
                    Execute settlement
                  </Button>
                )}

                {market.status === "settled" && (
                  <Link href={`/receipt/${marketId}`} className="text-sm underline">
                    View receipt →
                  </Link>
                )}
              </div>
            )}

            {busy && <p className="mt-3 text-sm text-muted-foreground">Sending {busy}…</p>}
            {error && <p className="mt-3 text-sm text-destructive">{error}</p>}
            {lastTx && (
              <a
                href={`https://explorer.solana.com/tx/${lastTx}?cluster=devnet`}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 block text-sm underline"
              >
                View last transaction ↗
              </a>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-col gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Market</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
              <dt className="text-muted-foreground">Kind</dt>
              <dd>{market.kind}{market.escalated ? " (escalated)" : ""}</dd>
              <dt className="text-muted-foreground">Status</dt>
              <dd>{market.status}</dd>
              <dt className="text-muted-foreground">End</dt>
              <dd>{fmtTs(market.endTs)}</dd>
              {market.kind === "price" && (
                <>
                  <dt className="text-muted-foreground">Comparator</dt>
                  <dd>{market.comparator} {market.threshold.toString()} (×10^{market.thresholdExpo})</dd>
                </>
              )}
              <dt className="text-muted-foreground">Rules hash</dt>
              <dd className="break-all font-mono text-xs">{market.rulesHash.toString("hex")}</dd>
            </dl>
            <a
              href={explorerLink(market.pmMarket)}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 block text-xs text-muted-foreground underline"
            >
              Explorer ↗
            </a>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
