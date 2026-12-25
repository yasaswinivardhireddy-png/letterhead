/** Reading and changing the settings of one merchant. */
import { ACCOUNT_HOLDER, type FieldRule, NAMES, type Problems, type Values, checkField, checkFields, normalise, rulesFor } from "@letterhead/core";
import { type Identity, traceId } from "@letterhead/node";
import { type Db, type Tx, asMerchant } from "@letterhead/node/db";
import type { Action, Role, Schedule } from "./generated.ts";
import type { AssessRisk } from "./risk.ts";
import { type Keyring, encrypt } from "./secrets.ts";

export const STEP_UP_MINUTES = 10;
/** Payouts wait this long after the bank account changed. */
const PAUSE_HOURS = 24;

export interface SettingsRows {
  merchant: { id: string; country: string; data_key: Buffer; key_id: string; confirmed_at: Date };
  user: { id: string; name: string; role: Role };
  profile: { version: number; legal_name: string; legal_name_in_review: string | null; trading_name: string; support_email: string; address: Values; tax_id_ending: string };
  payouts: { version: number; schedule: Schedule; holder: string; ending: string; status: "ACTIVE" | "IN_REVIEW"; paused_until: Date | null };
}

export type Outcome =
  | { kind: "Saved"; settings: SettingsRows; inReview: boolean }
  | { kind: "Rejected"; problems: Problems }
  | { kind: "Conflict"; settings: SettingsRows }
  | { kind: "StepUpRequired" }
  | { kind: "NotAllowed"; role: Role };

export interface Deps { db: Db; keyring: Keyring; assessRisk: AssessRisk; now?: () => number }

export async function load(tx: Tx, who: Identity): Promise<SettingsRows> {
  const { rows } = await tx.query(
    `SELECT to_jsonb(m) - 'data_key' AS merchant, m.data_key, m.confirmed_at, to_jsonb(u) - 'totp_secret' AS "user",
            to_jsonb(p) - 'tax_id' AS profile, to_jsonb(o) - 'bank' AS payouts, o.paused_until
     FROM merchants m JOIN users u ON u.merchant_id = m.id JOIN profiles p ON p.merchant_id = m.id JOIN payouts o ON o.merchant_id = m.id
     WHERE m.id = $1 AND u.id = $2`, [who.merchantId, who.userId]);
  const row = rows[0];
  if (!row) throw new Error("no such user");
  return { merchant: { ...row.merchant, data_key: row.data_key, confirmed_at: row.confirmed_at }, user: row.user, profile: row.profile,
    payouts: { ...row.payouts, paused_until: row.paused_until } };
}

interface Change {
  key: string;
  action: Action;
  roles: Role[];
  problems: Problems;
  /** Ids of the fields that change. Nothing is written if there are none. */
  fields: string[];
  sensitive: boolean;
  /** Applies the change. Returns false if somebody else changed the same settings first. */
  apply: (tx: Tx, inReview: boolean) => Promise<boolean>;
}
class Stale extends Error {}

export class SettingsService {
  readonly #deps: Deps;
  constructor(deps: Deps) { this.#deps = deps; }

  read(who: Identity): Promise<SettingsRows> {
    return asMerchant(this.#deps.db, who.merchantId, (tx) => load(tx, who));
  }

  activity(who: Identity, first: number): Promise<{ key: string; at: Date; actor: string; action: Action; fields: string[] }[]> {
    return asMerchant(this.#deps.db, who.merchantId, async (tx) => (await tx.query(
      `SELECT c.key, c.at, u.name AS actor, c.action, c.fields FROM changes c JOIN users u ON u.id = c.actor
       WHERE c.merchant_id = $1 ORDER BY c.at DESC LIMIT $2`, [who.merchantId, Math.min(Math.max(first, 1), 100)])).rows);
  }

  async updateProfile(who: Identity, input: { key: string; version: number; names: Values; address: Values; taxId: string | null }): Promise<Outcome> {
    const now = await this.read(who);
    const rules = rulesFor(now.merchant.country);
    const names = normalise(NAMES, input.names);
    const address = normalise(rules.address, input.address);
    const taxId = input.taxId === null ? null : rules.taxId.normalise(input.taxId);
    const problems = { ...checkFields(NAMES, names), ...checkFields(rules.address, address), ...single(rules.taxId, taxId) };
    const fields = [
      ...changed({ legalName: now.profile.legal_name, tradingName: now.profile.trading_name, supportEmail: now.profile.support_email }, names),
      ...changed(now.profile.address, address), ...(taxId === null ? [] : ["taxId"])];
    const legalName = fields.includes("legalName");
    return this.#change(who, now, {
      key: input.key, action: "UPDATE_PROFILE", roles: ["OWNER"], problems, fields, sensitive: legalName || taxId !== null,
      apply: async (tx, inReview) => {
        const waits = legalName && inReview;
        const { rowCount } = await tx.query(
          `UPDATE profiles SET version = version + 1, legal_name = $3, legal_name_in_review = $4, trading_name = $5, support_email = $6, address = $7,
                  tax_id = COALESCE($8, tax_id), tax_id_ending = COALESCE($9, tax_id_ending) WHERE merchant_id = $1 AND version = $2`,
          [who.merchantId, input.version, waits ? now.profile.legal_name : names.legalName, waits ? names.legalName : null, names.tradingName, names.supportEmail,
            address, taxId && this.#seal(now, taxId, "tax-id"), taxId?.slice(-4)]);
        return rowCount === 1;
      },
    });
  }

  async replaceAccount(who: Identity, input: { key: string; version: number; holder: string; bank: Values }): Promise<Outcome> {
    const now = await this.read(who);
    const { bank: rules } = rulesFor(now.merchant.country);
    const holder = ACCOUNT_HOLDER.normalise(input.holder);
    const bank = normalise(rules, input.bank);
    return this.#change(who, now, {
      key: input.key, action: "REPLACE_ACCOUNT", roles: ["OWNER", "FINANCE"], fields: [ACCOUNT_HOLDER.id, ...rules.map((r) => r.id)], sensitive: true,
      problems: { ...single(ACCOUNT_HOLDER, holder), ...checkFields(rules, bank) },
      apply: async (tx, inReview) => {
        const { rowCount } = await tx.query(
          `UPDATE payouts SET version = version + 1, holder = $3, bank = $4, ending = $5, status = $6, paused_until = $7 WHERE merchant_id = $1 AND version = $2`,
          [who.merchantId, input.version, holder, this.#seal(now, JSON.stringify(bank), "bank"), bank[rules.at(-1)!.id]!.slice(-4),
            inReview ? "IN_REVIEW" : "ACTIVE", new Date(this.#now() + PAUSE_HOURS * 3_600_000)]);
        return rowCount === 1;
      },
    });
  }

  async setSchedule(who: Identity, input: { key: string; version: number; schedule: Schedule }): Promise<Outcome> {
    const now = await this.read(who);
    return this.#change(who, now, {
      key: input.key, action: "SET_SCHEDULE", roles: ["OWNER", "FINANCE"], problems: {}, sensitive: false,
      fields: now.payouts.schedule === input.schedule ? [] : ["schedule"],
      apply: async (tx) => (await tx.query("UPDATE payouts SET version = version + 1, schedule = $3 WHERE merchant_id = $1 AND version = $2",
        [who.merchantId, input.version, input.schedule])).rowCount === 1,
    });
  }

  async confirmDetails(who: Identity, key: string): Promise<Outcome> {
    return this.#change(who, await this.read(who), {
      key, action: "CONFIRM_DETAILS", roles: ["OWNER"], problems: {}, fields: ["confirmation"], sensitive: false,
      apply: async (tx) => (await tx.query("UPDATE merchants SET confirmed_at = $2 WHERE id = $1", [who.merchantId, new Date(this.#now())])).rowCount === 1,
    });
  }

  /** The order matters: a retry gets its first answer again, even if rules or versions have moved on since. */
  async #change(who: Identity, now: SettingsRows, change: Change): Promise<Outcome> {
    const { db, assessRisk } = this.#deps;
    const earlier = await asMerchant(db, who.merchantId, (tx) => find(tx, who, change.key));
    if (earlier) return { kind: "Saved", settings: now, inReview: earlier.in_review };
    if (!change.roles.includes(now.user.role)) return { kind: "NotAllowed", role: now.user.role };
    if (Object.keys(change.problems).length) return { kind: "Rejected", problems: change.problems };
    if (!change.fields.length) return { kind: "Saved", settings: now, inReview: false };
    if (change.sensitive && this.#now() / 1000 - who.steppedUpAt > STEP_UP_MINUTES * 60) return { kind: "StepUpRequired" };
    // Asked before the transaction starts, so a slow answer does not hold database locks.
    const inReview = change.sensitive && (await assessRisk({ merchantId: who.merchantId, userId: who.userId, action: change.action, fields: change.fields })) === "review";
    try {
      return await asMerchant(db, who.merchantId, async (tx): Promise<Outcome> => {
        const { rowCount } = await tx.query(
          `INSERT INTO changes (merchant_id, key, action, actor, fields, in_review, trace_id) VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT DO NOTHING`,
          [who.merchantId, change.key, change.action, who.userId, change.fields, inReview, traceId() || null]);
        // The same request arrived twice at the same moment, and the other one was faster.
        if (!rowCount) return { kind: "Saved", settings: await load(tx, who), inReview: (await find(tx, who, change.key))!.in_review };
        if (!(await change.apply(tx, inReview))) throw new Stale();
        return { kind: "Saved", settings: await load(tx, who), inReview };
      });
    } catch (error) {
      if (error instanceof Stale) return { kind: "Conflict", settings: await this.read(who) };
      throw error;
    }
  }

  #now(): number { return (this.#deps.now ?? Date.now)(); }

  #seal(rows: SettingsRows, text: string, purpose: string): Buffer {
    const { id, data_key, key_id } = rows.merchant;
    return encrypt(this.#deps.keyring.open(id, data_key, key_id), text, `${id}/${purpose}`);
  }
}

const find = async (tx: Tx, who: Identity, key: string): Promise<{ in_review: boolean } | undefined> =>
  (await tx.query("SELECT in_review FROM changes WHERE merchant_id = $1 AND key = $2", [who.merchantId, key])).rows[0];
const changed = (before: Values, after: Values): string[] => Object.keys(after).filter((id) => (before[id] ?? "") !== after[id]);
function single(rule: FieldRule, value: string | null): Problems {
  const problem = value === null ? null : checkField(rule, value);
  return problem ? { [rule.id]: problem } : {};
}
