/** The register of micro-frontend releases, and the process that moves a new one from few users to all. */
import { type Decision, type RolloutState, newRollout, observe } from "@letterhead/experiments";
import { log } from "@letterhead/node";
import type { Pool, PoolClient } from "pg";
import { Counter, Gauge } from "prom-client";

/** Share of sessions that get the new release. Each step needs fresh evidence. */
export const STAGES = [0.05, 0.25, 0.5];

export interface Manifest {
  app: string;
  version: string;
  /** Version of the agreement between shell and micro-frontend. The shell only loads what it understands. */
  contract: number;
  entry: string;
  css: string;
  /** Files the browser should fetch early. */
  preload: string[];
  /** File name to SHA-384, checked by the browser and by the server before anything runs. */
  integrity: Record<string, string>;
  server: string;
  operations: Record<string, string>;
}
export interface Live { stable: Manifest; canary: { manifest: Manifest; share: number } | null }
interface Row { app: string; version: string; status: string; stage: number; manifest: Manifest; evidence: RolloutState | null; reason: string | null }

const views = new Counter({ name: "remote_views_total", help: "Page views with a micro-frontend, by what the user got", labelNames: ["app", "release", "outcome"] });
const decisions = new Counter({ name: "rollout_decisions_total", help: "Automatic decisions about releases", labelNames: ["app", "decision"] });
const shares = new Gauge({ name: "rollout_canary_share", help: "Share of sessions on a new release", labelNames: ["app"] });

export class Releases {
  readonly #db: Pool;
  #rows: Row[] = [];
  /** Evidence is updated in memory with every view and saved every second. */
  #dirty = new Set<Row>();
  constructor(db: Pool) { this.#db = db; }

  async refresh(): Promise<void> {
    await this.save();
    this.#rows = (await this.#db.query("SELECT * FROM releases WHERE status <> 'retired' ORDER BY created_at")).rows;
    for (const app of new Set(this.#rows.map((r) => r.app))) shares.set({ app }, this.#canary(app) ? STAGES[this.#canary(app)!.stage]! : 0);
  }

  async save(): Promise<void> {
    const rows = [...this.#dirty];
    this.#dirty.clear();
    for (const { app, version, evidence } of rows) {
      await this.#db.query("UPDATE releases SET evidence = $3 WHERE app = $1 AND version = $2 AND status = 'canary'", [app, version, JSON.stringify(evidence)]);
    }
  }

  live(): Record<string, Live> {
    return Object.fromEntries(this.#rows.filter((r) => r.status === "stable").map((stable) => {
      const canary = this.#canary(stable.app);
      return [stable.app, { stable: stable.manifest, canary: canary ? { manifest: canary.manifest, share: STAGES[canary.stage]! } : null }];
    }));
  }

  /** Operations of all releases that a browser may still have open, which includes the ones just rolled back. */
  operations(): Record<string, string> {
    return Object.assign({}, ...this.#rows.map((r) => r.manifest.operations)) as Record<string, string>;
  }

  overview(): object[] {
    return this.#rows.map(({ app, version, status, stage, evidence, reason }) => ({ app, version, status, share: status === "canary" ? STAGES[stage] : undefined, reason,
      canary: evidence?.canary, stable: evidence?.stable }));
  }

  /** The first release of an app goes live at once. Later ones start as canary and replace a canary that is still running. */
  async publish(manifest: Manifest): Promise<string> {
    const { app, version } = manifest;
    const first = !this.#rows.some((r) => r.app === app && r.status === "stable");
    await this.#transaction(async (tx) => {
      await tx.query("UPDATE releases SET status = 'retired', reason = 'replaced by a newer canary', decided_at = now() WHERE app = $1 AND status = 'canary'", [app]);
      await tx.query("INSERT INTO releases (app, version, status, manifest) VALUES ($1, $2, $3, $4)", [app, version, first ? "stable" : "canary", manifest]);
    });
    await this.refresh();
    log("info", "release published", { app, version, status: first ? "stable" : "canary" });
    return first ? "stable" : "canary";
  }

  /** Called for every page view. `failed` means the user did not get this release in working order. */
  async view(app: string, version: string, session: string, failed: boolean): Promise<Decision | "ignored"> {
    const canary = this.#canary(app);
    const release = canary?.version === version ? "canary" : this.#rows.some((r) => r.app === app && r.version === version && r.status === "stable") ? "stable" : null;
    if (!release) return "ignored";
    views.inc({ app, release, outcome: failed ? "failed" : "ok" });
    if (!canary) return "wait";
    const { rowCount } = await this.#db.query("INSERT INTO sessions (app, version, session, failed) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING", [app, version, session, failed]);
    if (!rowCount || canary.status !== "canary") return "ignored";
    canary.evidence ??= newRollout();
    const decision = observe(canary.evidence, release, failed);
    this.#dirty.add(canary);
    if (decision !== "wait") await this.#decide(canary, decision);
    return decision;
  }

  async #decide(canary: Row, decision: Decision): Promise<void> {
    const { app, version, stage, evidence } = canary;
    const seen = `${evidence!.canary.failures} of ${evidence!.canary.views} views failed, stable ${evidence!.stable.failures} of ${evidence!.stable.views}`;
    // Changed before the first await, so the next view already sees the decision.
    this.#dirty.delete(canary);
    if (decision === "roll back") {
      Object.assign(canary, { status: "rolled back", reason: seen });
      await this.#db.query("UPDATE releases SET status = 'rolled back', reason = $3, evidence = $4, decided_at = now() WHERE app = $1 AND version = $2", [app, version, seen, JSON.stringify(evidence)]);
    } else if (stage + 1 < STAGES.length) {
      Object.assign(canary, { stage: stage + 1, evidence: newRollout() });
      await this.#db.query("UPDATE releases SET stage = $3, evidence = NULL WHERE app = $1 AND version = $2", [app, version, stage + 1]);
    } else {
      const old = this.#rows.find((r) => r.app === app && r.status === "stable")!;
      old.status = "retired";
      canary.status = "stable";
      await this.#transaction(async (tx) => {
        await tx.query("UPDATE releases SET status = 'retired', decided_at = now() WHERE app = $1 AND version = $2", [app, old.version]);
        await tx.query("UPDATE releases SET status = 'stable', evidence = NULL, reason = $3, decided_at = now() WHERE app = $1 AND version = $2", [app, version, seen]);
      });
    }
    shares.set({ app }, canary.status === "canary" ? STAGES[canary.stage]! : 0);
    decisions.inc({ app, decision });
    log(decision === "roll back" ? "warn" : "info", `rollout: ${decision}`, { app, version, seen });
  }

  async #transaction(work: (tx: PoolClient) => Promise<void>): Promise<void> {
    const tx = await this.#db.connect();
    try {
      await tx.query("BEGIN");
      await work(tx);
      await tx.query("COMMIT");
    } catch (error) {
      await tx.query("ROLLBACK").catch(() => {});
      throw error;
    } finally {
      tx.release();
    }
  }

  #canary(app: string): Row | undefined { return this.#rows.find((r) => r.app === app && r.status === "canary"); }
}
