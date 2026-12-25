/** Re-encrypts every data key with the first key in MASTER_KEYS. Afterwards the old master key can be removed. */
import { pathToFileURL } from "node:url";
import { type Db, asMerchant, connect } from "@letterhead/node/db";
import { Keyring } from "./secrets.ts";

export async function rotateKeys(db: Db, keyring: Keyring, merchantIds: string[]): Promise<number> {
  let rotated = 0;
  for (const id of merchantIds) {
    rotated += await asMerchant(db, id, async (tx) => {
      const { rows } = await tx.query("SELECT data_key, key_id FROM merchants WHERE id = $1 AND key_id <> $2 FOR UPDATE", [id, keyring.current]);
      if (!rows[0]) return 0;
      const { sealed, keyId } = keyring.seal(id, keyring.open(id, rows[0].data_key, rows[0].key_id));
      await tx.query("UPDATE merchants SET data_key = $2, key_id = $3 WHERE id = $1", [id, sealed, keyId]);
      return 1;
    });
  }
  return rotated;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const db = connect(process.env.DATABASE_URL!);
  console.log("rotated", await rotateKeys(db, new Keyring(process.env.MASTER_KEYS!), process.argv.slice(2)));
  await db.end();
}
