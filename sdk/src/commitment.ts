import { createHash, randomBytes } from "node:crypto";
import type { PublicKey } from "@solana/web3.js";

export type Choice = "yes" | "no";

/**
 * Commit-reveal scheme for jury votes (docs/04-protocol-spec.md `commit_vote`),
 * matching `programs/verdict/src/instructions/jury.rs::compute_commitment` exactly:
 *
 * commitment = sha256(market_id_le(8) || choice_byte(1) || salt(32) || juror_pubkey(32))
 */
export function computeCommitment(
  marketId: bigint,
  choice: Choice,
  salt: Buffer,
  juror: PublicKey,
): Buffer {
  if (salt.length !== 32) throw new Error("salt must be 32 bytes");
  const marketIdBuf = Buffer.alloc(8);
  marketIdBuf.writeBigUInt64LE(marketId);
  const choiceByte = Buffer.from([choice === "yes" ? 0 : 1]);
  return createHash("sha256")
    .update(Buffer.concat([marketIdBuf, choiceByte, salt, juror.toBuffer()]))
    .digest();
}

/** A fresh random 32-byte salt for a commit. Save it locally — reveal needs it back. */
export function generateSalt(): Buffer {
  return randomBytes(32);
}
