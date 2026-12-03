"use client";

import { useCallback, useEffect, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import {
  computeCommitment,
  generateSalt,
  type Choice,
  type Config,
  type Juror,
} from "@verdict-protocol/sdk";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { WalletButton } from "@/components/wallet-button";
import { fetchConfig, readOnlyVerdictClient } from "@/lib/verdict-client";
import { useVerdict } from "@/lib/use-verdict";

interface SavedVote {
  choice: Choice;
  saltHex: string;
}

function storageKey(authority: string, marketId: string): string {
  return `verdict:vote:${authority}:${marketId}`;
}

function saveVote(authority: string, marketId: string, vote: SavedVote) {
  try {
    localStorage.setItem(storageKey(authority, marketId), JSON.stringify(vote));
  } catch {
    // localStorage unavailable (private mode etc.) - backup download is the fallback.
  }
}

function loadVote(authority: string, marketId: string): SavedVote | null {
  try {
    const raw = localStorage.getItem(storageKey(authority, marketId));
    return raw ? (JSON.parse(raw) as SavedVote) : null;
  } catch {
    return null;
  }
}

function downloadBackup(authority: string, marketId: string, vote: SavedVote) {
  const blob = new Blob(
    [JSON.stringify({ authority, marketId, ...vote }, null, 2)],
    { type: "application/json" },
  );
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `verdict-vote-${marketId}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function JurorPanel() {
  const { publicKey, connected } = useWallet();
  const verdict = useVerdict();
  const [config, setConfig] = useState<Config | null>(null);
  const [juror, setJuror] = useState<Juror | null>(null);
  const [stakeInput, setStakeInput] = useState("50");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const client = readOnlyVerdictClient();
    const cfg = await fetchConfig(client.connection);
    setConfig(cfg);
    if (publicKey) setJuror(await client.getJuror(publicKey));
  }, [publicKey]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  async function run(label: string, fn: () => Promise<string>) {
    setBusy(label);
    setError(null);
    try {
      await fn();
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  // --- commit ---
  const [commitMarketId, setCommitMarketId] = useState("");
  const [commitChoice, setCommitChoice] = useState<Choice>("yes");

  async function commit() {
    if (!verdict || !publicKey || !commitMarketId) return;
    const marketId = BigInt(commitMarketId);
    const salt = generateSalt();
    const commitment = computeCommitment(marketId, commitChoice, salt, publicKey);
    await run("commit", async () => {
      const sig = await verdict.commitVote(publicKey, marketId, commitment);
      const vote: SavedVote = { choice: commitChoice, saltHex: salt.toString("hex") };
      saveVote(publicKey.toBase58(), commitMarketId, vote);
      downloadBackup(publicKey.toBase58(), commitMarketId, vote);
      return sig;
    });
  }

  // --- reveal ---
  const [revealMarketId, setRevealMarketId] = useState("");
  const [restoreJson, setRestoreJson] = useState("");

  async function reveal() {
    if (!verdict || !publicKey || !revealMarketId) return;
    let saved = loadVote(publicKey.toBase58(), revealMarketId);
    if (!saved && restoreJson) {
      try {
        const parsed = JSON.parse(restoreJson);
        saved = { choice: parsed.choice, saltHex: parsed.saltHex };
      } catch {
        setError("Backup JSON is malformed");
        return;
      }
    }
    if (!saved) {
      setError("No saved commit for this market - paste your backup JSON below");
      return;
    }
    await run("reveal", () =>
      verdict.revealVote(
        publicKey,
        BigInt(revealMarketId),
        saved!.choice,
        Buffer.from(saved!.saltHex, "hex"),
      ),
    );
  }

  if (!connected) {
    return (
      <Card>
        <CardContent className="flex items-center gap-3 pt-6">
          <p className="text-sm text-muted-foreground">Connect a wallet to register as a juror.</p>
          <WalletButton />
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle>Juror status</CardTitle>
        </CardHeader>
        <CardContent>
          {juror ? (
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
              <dt className="text-muted-foreground">Stake</dt>
              <dd>{juror.stake.toString()} (raw units)</dd>
              <dt className="text-muted-foreground">Approved</dt>
              <dd>{juror.approved ? "Yes" : "No - waiting on admin"}</dd>
              <dt className="text-muted-foreground">Active disputes</dt>
              <dd>{juror.activeDisputes}</dd>
              <dt className="text-muted-foreground">Votes cast (rewarded)</dt>
              <dd>{juror.votesCast}</dd>
            </dl>
          ) : (
            <div className="flex items-end gap-3">
              <div>
                <Label htmlFor="stake">Stake (raw bond-mint units)</Label>
                <Input
                  id="stake"
                  value={stakeInput}
                  onChange={(e) => setStakeInput(e.target.value)}
                  inputMode="numeric"
                />
              </div>
              <Button
                disabled={busy !== null || !config}
                onClick={() =>
                  verdict &&
                  config &&
                  run("register_juror", () =>
                    verdict.registerJuror(verdict.wallet.publicKey, BigInt(stakeInput), config.bondMint),
                  )
                }
              >
                Register as juror
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Commit a vote</CardTitle>
          <CardDescription>
            A random salt is generated locally, saved to this browser, and downloaded as a backup file —
            you need it to reveal later.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-end gap-3">
          <div>
            <Label htmlFor="commit-market">Market id</Label>
            <Input
              id="commit-market"
              value={commitMarketId}
              onChange={(e) => setCommitMarketId(e.target.value)}
              inputMode="numeric"
            />
          </div>
          <div className="flex gap-2">
            {(["yes", "no"] as const).map((c) => (
              <Button
                key={c}
                type="button"
                variant={commitChoice === c ? "default" : "outline"}
                size="sm"
                className="rounded-full"
                onClick={() => setCommitChoice(c)}
              >
                {c.toUpperCase()}
              </Button>
            ))}
          </div>
          <Button disabled={busy !== null || !commitMarketId} onClick={commit}>
            Commit
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Reveal a vote</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <Label htmlFor="reveal-market">Market id</Label>
              <Input
                id="reveal-market"
                value={revealMarketId}
                onChange={(e) => setRevealMarketId(e.target.value)}
                inputMode="numeric"
              />
            </div>
            <Button disabled={busy !== null || !revealMarketId} onClick={reveal}>
              Reveal
            </Button>
          </div>
          <div>
            <Label htmlFor="restore">Lost your local save? Paste the backup JSON</Label>
            <Input
              id="restore"
              value={restoreJson}
              onChange={(e) => setRestoreJson(e.target.value)}
              placeholder='{"choice":"yes","saltHex":"..."}'
            />
          </div>
        </CardContent>
      </Card>

      {busy && <p className="text-sm text-muted-foreground">Sending {busy}…</p>}
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
