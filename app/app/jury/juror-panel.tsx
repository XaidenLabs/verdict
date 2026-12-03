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
import { Input } from "@/components/ui/input";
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

function Label({ htmlFor, children }: { htmlFor: string; children: React.ReactNode }) {
  return (
    <label
      htmlFor={htmlFor}
      style={{ display: "block", fontSize: "0.78rem", color: "var(--vd-text-muted)", marginBottom: "0.3rem" }}
    >
      {children}
    </label>
  );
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
      <div
        className="vd-docs-card"
        style={{ display: "flex", alignItems: "center", gap: "1rem", flexWrap: "wrap" }}
      >
        <p style={{ color: "var(--vd-text-muted)", fontSize: "0.9rem" }}>
          Connect a wallet to register as a juror.
        </p>
        <WalletButton />
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
      <div className="vd-docs-card">
        <p className="vd-section-label">Juror status</p>
        {juror ? (
          <dl className="vd-dl">
            <dt>Stake</dt>
            <dd>{juror.stake.toString()} (raw units)</dd>
            <dt>Approved</dt>
            <dd>{juror.approved ? "Yes" : "No - waiting on admin"}</dd>
            <dt>Active disputes</dt>
            <dd>{juror.activeDisputes}</dd>
            <dt>Votes cast (rewarded)</dt>
            <dd>{juror.votesCast}</dd>
          </dl>
        ) : (
          <div style={{ display: "flex", alignItems: "flex-end", gap: "0.75rem", flexWrap: "wrap" }}>
            <div>
              <Label htmlFor="stake">Stake (raw bond-mint units)</Label>
              <Input
                id="stake"
                className="vd-input"
                value={stakeInput}
                onChange={(e) => setStakeInput(e.target.value)}
                inputMode="numeric"
              />
            </div>
            <button
              type="button"
              className="vd-btn vd-btn-primary"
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
            </button>
          </div>
        )}
      </div>

      <div className="vd-docs-card">
        <p className="vd-section-label">Commit a vote</p>
        <p style={{ fontSize: "0.8rem", color: "var(--vd-text-muted)", marginBottom: "0.75rem" }}>
          A random salt is generated locally, saved to this browser, and
          downloaded as a backup file — you need it to reveal later.
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-end", gap: "0.75rem" }}>
          <div>
            <Label htmlFor="commit-market">Market id</Label>
            <Input
              id="commit-market"
              className="vd-input"
              value={commitMarketId}
              onChange={(e) => setCommitMarketId(e.target.value)}
              inputMode="numeric"
            />
          </div>
          <div style={{ display: "flex", gap: "0.5rem" }}>
            {(["yes", "no"] as const).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCommitChoice(c)}
                className={`vd-segment ${commitChoice === c ? "vd-segment-active" : ""}`}
              >
                {c.toUpperCase()}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="vd-btn vd-btn-primary"
            disabled={busy !== null || !commitMarketId}
            onClick={commit}
          >
            Commit
          </button>
        </div>
      </div>

      <div className="vd-docs-card">
        <p className="vd-section-label">Reveal a vote</p>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-end", gap: "0.75rem" }}>
          <div>
            <Label htmlFor="reveal-market">Market id</Label>
            <Input
              id="reveal-market"
              className="vd-input"
              value={revealMarketId}
              onChange={(e) => setRevealMarketId(e.target.value)}
              inputMode="numeric"
            />
          </div>
          <button
            type="button"
            className="vd-btn vd-btn-primary"
            disabled={busy !== null || !revealMarketId}
            onClick={reveal}
          >
            Reveal
          </button>
        </div>
        <div style={{ marginTop: "0.75rem" }}>
          <Label htmlFor="restore">Lost your local save? Paste the backup JSON</Label>
          <Input
            id="restore"
            className="vd-input"
            value={restoreJson}
            onChange={(e) => setRestoreJson(e.target.value)}
            placeholder='{"choice":"yes","saltHex":"..."}'
          />
        </div>
      </div>

      {busy && <p style={{ fontSize: "0.85rem", color: "var(--vd-text-muted)" }}>Sending {busy}…</p>}
      {error && <p style={{ fontSize: "0.85rem", color: "#f87171" }}>{error}</p>}
    </div>
  );
}
