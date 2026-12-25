/** Identity passed from the shell to the API. Signed, and valid for one minute, so a leaked one is soon useless. */
import { SignJWT, jwtVerify } from "jose";

export interface Identity {
  userId: string;
  merchantId: string;
  /** When the user last entered an authenticator code, in seconds since 1970. 0 if never. */
  steppedUpAt: number;
}

const secret = (): Uint8Array => {
  const value = process.env.INTERNAL_TOKEN_SECRET ?? "";
  if (value.length < 32) throw new Error("INTERNAL_TOKEN_SECRET needs at least 32 characters");
  return new TextEncoder().encode(value);
};

export const signIdentity = (identity: Identity): Promise<string> =>
  new SignJWT({ mid: identity.merchantId, sua: identity.steppedUpAt }).setProtectedHeader({ alg: "HS256" })
    .setSubject(identity.userId).setAudience("graph").setIssuedAt().setExpirationTime("60s").sign(secret());

export async function verifyIdentity(authorization: string | null | undefined): Promise<Identity | null> {
  try {
    const { payload } = await jwtVerify(authorization?.replace(/^Bearer /, "") ?? "", secret(), { algorithms: ["HS256"], audience: "graph", clockTolerance: 5 });
    return { userId: payload.sub!, merchantId: String(payload.mid), steppedUpAt: Number(payload.sua) };
  } catch {
    return null;
  }
}
