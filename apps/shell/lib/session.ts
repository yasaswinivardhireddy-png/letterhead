/** The session is an encrypted cookie, so any server can read it and the browser cannot. */
import { createHash, createHmac } from "node:crypto";
import { EncryptJWT, jwtDecrypt } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export interface Session { userId: string; merchantId: string; sid: string; steppedUpAt: number }

// The browser only accepts this name with Secure, without a Domain, and for the whole site.
const COOKIE = "__Host-letterhead";
const HOURS = 8;
const secret = (): string => {
  const value = process.env.SESSION_SECRET ?? "";
  if (value.length < 32) throw new Error("SESSION_SECRET needs at least 32 characters");
  return value;
};
const key = (): Uint8Array => createHash("sha256").update(secret()).digest();

export async function readSession(): Promise<Session | null> {
  const value = (await cookies()).get(COOKIE)?.value;
  if (!value) return null;
  try {
    const { payload } = await jwtDecrypt(value, key(), { keyManagementAlgorithms: ["dir"], contentEncryptionAlgorithms: ["A256GCM"] });
    return payload.session as Session;
  } catch {
    return null;
  }
}

export async function requireSession(locale: string): Promise<Session> {
  return (await readSession()) ?? redirect(`/${locale}/sign-in`);
}

export async function writeSession(session: Session | null): Promise<void> {
  const options = { httpOnly: true, secure: true, sameSite: "lax", path: "/" } as const;
  const jar = await cookies();
  if (!session) { jar.set(COOKIE, "", { ...options, maxAge: 0 }); return; }
  const value = await new EncryptJWT({ session }).setProtectedHeader({ alg: "dir", enc: "A256GCM" }).setIssuedAt().setExpirationTime(`${HOURS}h`).encrypt(key());
  jar.set(COOKIE, value, { ...options, maxAge: HOURS * 3600 });
}

/** Stands for a user or session in analytics. Cannot be turned back into the original. */
export const pseudonym = (value: string): string => createHmac("sha256", secret()).update(value).digest("hex").slice(0, 20);
