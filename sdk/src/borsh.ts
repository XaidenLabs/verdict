import { Buffer } from "buffer";
import { sha256 } from "@noble/hashes/sha256";

/**
 * Minimal hand-rolled borsh encoding for instruction args - the same
 * approach `programs/verdict/tests/common/mod.rs` uses on the Rust side
 * (see its comment for why: avoids pulling in a second borsh/Anchor-client
 * dependency just to encode a handful of primitives). Anchor's instruction
 * discriminator is `sha256("global:<name>")[0..8]`.
 *
 * Uses `@noble/hashes` rather than `node:crypto` because this file also runs
 * in the browser (Studio, Jury): Turbopack doesn't polyfill Node's `crypto`
 * module, and `@noble/hashes` is a pure-JS, isomorphic implementation with
 * the exact same digest either way.
 */
export function discriminator(name: string): Buffer {
  return Buffer.from(sha256(Buffer.from(`global:${name}`, "utf8"))).subarray(0, 8);
}

/** Account discriminator: `sha256("account:<Name>")[0..8]` (note the PascalCase name). */
export function accountDiscriminator(name: string): Buffer {
  return Buffer.from(sha256(Buffer.from(`account:${name}`, "utf8"))).subarray(0, 8);
}

export function encU16(v: number): Buffer {
  const b = Buffer.alloc(2);
  b.writeUInt16LE(v);
  return b;
}

export function encU64(v: bigint | number): Buffer {
  const b = Buffer.alloc(8);
  b.writeBigUInt64LE(BigInt(v));
  return b;
}

export function encI64(v: bigint | number): Buffer {
  const b = Buffer.alloc(8);
  b.writeBigInt64LE(BigInt(v));
  return b;
}

export function encI32(v: number): Buffer {
  const b = Buffer.alloc(4);
  b.writeInt32LE(v);
  return b;
}

export function encBool(v: boolean): Buffer {
  return Buffer.from([v ? 1 : 0]);
}

export function encString(s: string): Buffer {
  const body = Buffer.from(s, "utf8");
  const len = Buffer.alloc(4);
  len.writeUInt32LE(body.length);
  return Buffer.concat([len, body]);
}

/** Pads/validates a feed id or rules hash to exactly 32 bytes. */
export function encBytes32(b: Buffer): Buffer {
  if (b.length !== 32) throw new Error(`expected 32 bytes, got ${b.length}`);
  return b;
}

const BASE58_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

/** Base58 encode, for RPC `memcmp` filters (bs58 isn't a direct dependency here). */
export function base58Encode(bytes: Buffer): string {
  if (bytes.length === 0) return "";
  let digits = [0];
  for (const byte of bytes) {
    let carry = byte;
    for (let i = 0; i < digits.length; i++) {
      carry += digits[i] << 8;
      digits[i] = carry % 58;
      carry = Math.floor(carry / 58);
    }
    while (carry > 0) {
      digits.push(carry % 58);
      carry = Math.floor(carry / 58);
    }
  }
  let leadingZeros = 0;
  for (const byte of bytes) {
    if (byte === 0) leadingZeros++;
    else break;
  }
  return (
    BASE58_ALPHABET[0].repeat(leadingZeros) +
    digits
      .reverse()
      .map((d) => BASE58_ALPHABET[d])
      .join("")
  );
}
