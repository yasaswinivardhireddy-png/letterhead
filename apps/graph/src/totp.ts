/** Time-based one-time codes, RFC 6238, as used by every authenticator app. */
import { createHmac, timingSafeEqual } from "node:crypto";

export const currentStep = (now: number): number => Math.floor(now / 30_000);

export function codeAt(secret: Buffer, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const digest = createHmac("sha1", secret).update(counter).digest();
  const offset = digest[19]! & 15;
  return String((digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

/** Returns the time step of a correct code, or null. Accepts the neighbouring steps, because clocks drift. */
export function matchStep(secret: Buffer, code: string, now: number): number | null {
  if (!/^\d{6}$/.test(code)) return null;
  const around = currentStep(now);
  return [around - 1, around, around + 1].find((step) => timingSafeEqual(Buffer.from(codeAt(secret, step)), Buffer.from(code))) ?? null;
}
