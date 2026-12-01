import { createHash, randomBytes } from "node:crypto";

export type Choice = "yes" | "no";

/**
 * Commit-reveal scheme for jury votes (docs/03-architecture.md `Vote.commitment`).
 *
 * DRAFT — not yet implemented on-chain (jury lands Day 4, build plan P0 #5).
 * Confirm this exact byte layout with Alfred before `commit_vote` is written,
 * since the on-chain handler must hash salts the identical way.
 *
 * commitment = sha256(market_id_le(8) || choice_byte(1) || salt(32))
 *
 * The juror's own pubkey is deliberately left out: the `Vote` PDA is already
 * seeded by `[b"vote", vmarket, juror]`, so two jurors committing the same
 * (choice, salt) pair can't collide or be swapped for one another.
 */
export function computeCommitment(marketId: bigint, choice: Choice, salt: Buffer): Buffer {
  if (salt.length !== 32) throw new Error("salt must be 32 bytes");
  const marketIdBuf = Buffer.alloc(8);
  marketIdBuf.writeBigUInt64LE(marketId);
  const choiceByte = Buffer.from([choice === "yes" ? 0 : 1]);
  return createHash("sha256").update(Buffer.concat([marketIdBuf, choiceByte, salt])).digest();
}

/** A fresh random 32-byte salt for a commit. Save it locally — reveal needs it back. */
export function generateSalt(): Buffer {
  return randomBytes(32);
}
