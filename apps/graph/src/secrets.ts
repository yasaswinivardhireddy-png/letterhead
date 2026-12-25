/**
 * Envelope encryption for tax ids, bank details and authenticator secrets (AES-256-GCM).
 *
 * Each merchant has a data key, and master keys only ever encrypt data keys. Replacing a master key therefore means
 * re-encrypting one small value per merchant, not all data. Every ciphertext is bound to its merchant and purpose, so
 * copying it into another row makes it unreadable.
 */
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

export function encrypt(key: Buffer, text: string | Buffer, context: string): Buffer {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv).setAAD(Buffer.from(context));
  const body = Buffer.concat([cipher.update(text), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]);
}

export function decrypt(key: Buffer, sealed: Buffer, context: string): Buffer {
  const decipher = createDecipheriv("aes-256-gcm", key, sealed.subarray(0, 12), { authTagLength: 16 })
    .setAAD(Buffer.from(context)).setAuthTag(sealed.subarray(12, 28));
  return Buffer.concat([decipher.update(sealed.subarray(28)), decipher.final()]);
}

export class Keyring {
  readonly #keys: Map<string, Buffer>;
  readonly current: string;

  /** "2026-12=<base64>,2025-12=<base64>": the first key encrypts, all of them decrypt. */
  constructor(spec: string) {
    this.#keys = new Map(spec.split(",").map((entry) => {
      const split = entry.indexOf("=");
      const key = Buffer.from(entry.slice(split + 1), "base64");
      if (split < 1 || key.length !== 32) throw new Error("MASTER_KEYS needs entries like name=<32 bytes in base64>");
      return [entry.slice(0, split), key];
    }));
    this.current = this.#keys.keys().next().value!;
  }

  newDataKey(merchantId: string): { sealed: Buffer; keyId: string; key: Buffer } {
    const key = randomBytes(32);
    return { key, ...this.seal(merchantId, key) };
  }

  seal(merchantId: string, dataKey: Buffer): { sealed: Buffer; keyId: string } {
    return { sealed: encrypt(this.#keys.get(this.current)!, dataKey, `${merchantId}/data-key`), keyId: this.current };
  }

  open(merchantId: string, sealed: Buffer, keyId: string): Buffer {
    const master = this.#keys.get(keyId);
    if (!master) throw new Error(`master key '${keyId}' is not configured`);
    return decrypt(master, sealed, `${merchantId}/data-key`);
  }
}
