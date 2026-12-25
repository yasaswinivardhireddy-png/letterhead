import type { Identity } from "@letterhead/node";
import { type Db, asMerchant } from "@letterhead/node/db";
import { type Keyring, decrypt } from "./secrets.ts";
import { matchStep } from "./totp.ts";

const MAX_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

/** Checks an authenticator code. Attempts are counted in the database, so asking several servers does not help guessing. */
export function verifyCode(db: Db, keyring: Keyring, who: Identity, code: string, now = Date.now()): Promise<"ok" | "wrong" | "locked"> {
  return asMerchant(db, who.merchantId, async (tx) => {
    const { rows } = await tx.query(
      `SELECT u.totp_secret, u.totp_step, u.failed_attempts, u.locked_until, m.data_key, m.key_id
       FROM users u JOIN merchants m ON m.id = u.merchant_id WHERE u.id = $1 FOR UPDATE OF u`, [who.userId]);
    const user = rows[0];
    if (!user) return "wrong";
    if (user.locked_until && user.locked_until.getTime() > now) return "locked";
    const secret = decrypt(keyring.open(who.merchantId, user.data_key, user.key_id), user.totp_secret, `${who.userId}/totp`);
    const step = matchStep(secret, code, now);
    if (step !== null && step > Number(user.totp_step)) {
      await tx.query("UPDATE users SET totp_step = $2, failed_attempts = 0, locked_until = NULL WHERE id = $1", [who.userId, step]);
      return "ok";
    }
    const locked = user.failed_attempts + 1 >= MAX_ATTEMPTS;
    await tx.query("UPDATE users SET failed_attempts = $2, locked_until = $3 WHERE id = $1",
      [who.userId, locked ? 0 : user.failed_attempts + 1, locked ? new Date(now + LOCK_MINUTES * 60_000) : null]);
    return locked ? "locked" : "wrong";
  });
}
