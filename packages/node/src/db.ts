import { readFile, readdir } from "node:fs/promises";
import pg from "pg";

export type Db = pg.Pool;
export type Tx = pg.PoolClient;

export const connect = (url: string, connectionTimeoutMillis = 2000): Db => new pg.Pool({ connectionString: url, max: 20, connectionTimeoutMillis, statement_timeout: 5000 });

/** Runs `work` in a transaction that can only see the rows of one merchant (row-level security). */
export async function asMerchant<T>(db: Db, merchantId: string, work: (tx: Tx) => Promise<T>): Promise<T> {
  const tx = await db.connect();
  try {
    await tx.query("BEGIN");
    await tx.query("SELECT set_config('app.merchant', $1, true)", [merchantId]);
    const result = await work(tx);
    await tx.query("COMMIT");
    return result;
  } catch (error) {
    await tx.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    tx.release();
  }
}

/** PostgreSQL ignores row-level security for superusers. Without this check that would go unnoticed. */
export async function requireRowLevelSecurity(db: Db): Promise<void> {
  const { rows } = await db.query("SELECT rolsuper OR rolbypassrls AS bypasses FROM pg_roles WHERE rolname = current_user");
  if (rows[0]?.bypasses !== false) throw new Error("this database role bypasses row-level security; use one that is not a superuser");
}

/** Applies new migrations in order. Safe when several servers start at once. */
export async function migrate(db: Db, name: string, folder: URL): Promise<void> {
  const tx = await db.connect();
  try {
    await tx.query("BEGIN");
    await tx.query("SELECT pg_advisory_xact_lock(hashtext('migrate'))");
    await tx.query("CREATE TABLE IF NOT EXISTS migrations (service text, file text, PRIMARY KEY (service, file))");
    const done = new Set((await tx.query("SELECT file FROM migrations WHERE service = $1", [name])).rows.map((row) => row.file));
    for (const file of (await readdir(folder)).filter((f) => f.endsWith(".sql") && !done.has(f)).sort()) {
      await tx.query(await readFile(new URL(file, folder), "utf8"));
      await tx.query("INSERT INTO migrations VALUES ($1, $2)", [name, file]);
    }
    await tx.query("COMMIT");
  } catch (error) {
    await tx.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    tx.release();
  }
}
