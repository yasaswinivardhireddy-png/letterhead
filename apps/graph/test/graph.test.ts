/** The API against a real PostgreSQL, through the same HTTP handler that runs in production. */
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { type Server, createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { COUNTRIES } from "@letterhead/core";
import { signIdentity, verifyIdentity } from "@letterhead/node";
import { asMerchant, connect, migrate, requireRowLevelSecurity } from "@letterhead/node/db";
import { parse } from "graphql";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { persisted } from "../../../scripts/persisted-operations.ts";
import { demoCode, seedDemo } from "../src/demo.ts";
import type { AssessRisk } from "../src/risk.ts";
import { rotateKeys } from "../src/rotate-keys.ts";
import { Keyring, decrypt, encrypt } from "../src/secrets.ts";
import { Operations, createGraph } from "../src/server.ts";
import { codeAt, matchStep } from "../src/totp.ts";

process.env.INTERNAL_TOKEN_SECRET = "a-secret-that-only-exists-in-tests";
const db = connect(process.env.TEST_DATABASE_URL ?? "postgresql://letterhead:letterhead@127.0.0.1:55433/letterhead_test", 30_000);
const oldKey = `old=${randomBytes(32).toString("base64")}`;
const keyring = new Keyring(`new=${randomBytes(32).toString("base64")},${oldKey}`);
const suffix = `-${randomBytes(4).toString("hex")}`;

const documents = ["profile", "payouts"].flatMap((app) => persisted([parse(readFileSync(`apps/${app}/src/operations.graphql`, "utf8"))]));
const id = (name: string) => documents.find((d) => d.name === name)!.id;
let risk: AssessRisk = async () => "allow";
let clock = Date.now();
let server: Server;
let url: string;

beforeAll(async () => {
  await migrate(db, "graph", new URL("../src/migrations/", import.meta.url));
  await seedDemo(db, new Keyring(oldKey), Object.keys(COUNTRIES), suffix);
  const handle = createGraph({ db, keyring, assessRisk: (change) => risk(change), now: () => clock },
    new Operations(Object.fromEntries(documents.map((d) => [d.id, d.text]))), false);
  server = createServer((request, response) => void handle(request, response)).listen(0);
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => { server.close(); await db.end(); });

type Json = Record<string, any>;
async function call(user: string, operation: string, input?: Json, steppedUp = true): Promise<Json> {
  const token = await signIdentity({ userId: user + suffix, merchantId: `mer_${user.slice(0, 2)}${suffix}`, steppedUpAt: steppedUp ? clock / 1000 : 0 });
  const response = await fetch(`${url}/graphql`, { method: "POST", headers: { authorization: `Bearer ${token}` },
    body: JSON.stringify({ variables: input && { input }, extensions: { persistedQuery: { version: 1, sha256Hash: operation.length === 64 ? operation : id(operation) } } }) });
  return response.json() as Promise<Json>;
}
const change = async (user: string, operation: string, input: Json, steppedUp = true): Promise<Json> => {
  const { data, errors } = await call(user, operation, { key: randomBytes(8).toString("hex"), ...input }, steppedUp);
  if (errors) throw new Error(JSON.stringify(errors));
  return Object.values(data!)[0] as Json;
};
const profile = async (user: string) => (await call(user, "ProfileSettings")).data.settings.profile;
const form = async (user: string, changes: Json = {}) => {
  const { version, legalName, tradingName, supportEmail, address } = await profile(user);
  return { version, legalName, tradingName, supportEmail, address, ...changes };
};
const account = (version: number, bank: Json) => ({ version, holder: "Asha Rao", bank: Object.entries(bank).map(([field, value]) => ({ field, value })) });
const newBank = { ifsc: "SBIN0001234", accountNumber: "9988776655" };
const exampleBank = (country: string) => Object.fromEntries(COUNTRIES[country]!.bank.map((rule) => [rule.id, rule.example]));
const payouts = async (user: string) => (await call(user, "PayoutSettings")).data.settings.payouts;

describe("changing settings", () => {
  it("saves, and writes one line of audit trail without the values", async () => {
    const result = await change("in-owner", "SaveProfile", await form("in-owner", { tradingName: "Chai Point  Cafés" }));
    expect(result).toMatchObject({ __typename: "Saved", inReview: false, settings: { profile: { tradingName: "Chai Point Cafés", version: 2 } } });
    const { rows } = await asMerchant(db, `mer_in${suffix}`, (tx) => tx.query("SELECT action, fields, actor FROM changes ORDER BY at DESC LIMIT 1"));
    expect(rows).toEqual([{ action: "UPDATE_PROFILE", fields: ["tradingName"], actor: `in-owner${suffix}` }]);
  });

  it("reports every wrong field with the rules of the merchant's country", async () => {
    const address = [{ field: "line1", value: "" }, { field: "city", value: "Berlin" }, { field: "postalCode", value: "1011" }];
    const result = await change("de-owner", "SaveProfile", await form("de-owner", { address, taxId: "DE136695977", supportEmail: "nope" }));
    expect(result.problems).toEqual(expect.arrayContaining([{ field: "line1", problem: "required" }, { field: "postalCode", problem: "format" },
      { field: "taxId", problem: "checksum" }, { field: "supportEmail", problem: "format" }]));
  });

  it("applies a change once, however often and however simultaneously it is sent", async () => {
    const before = await payouts("us-finance");
    const input = { key: "same", version: before.version, schedule: "DAILY" };
    const results = await Promise.all(Array.from({ length: 12 }, () => change("us-finance", "SetSchedule", input)));
    results.push(await change("us-finance", "SetSchedule", input));
    expect(new Set(results.map((r) => r.__typename))).toEqual(new Set(["Saved"]));
    expect((await payouts("us-finance")).version).toBe(before.version + 1);
  });

  it("applies a change once, even if copies arrive while the risk service is still thinking about the first", async () => {
    const { version } = await payouts("de-finance");
    let waiting = 0;
    let everybodyIsHere = () => {};
    const start = new Promise<void>((resolve) => { everybodyIsHere = resolve; });
    risk = async () => { if (++waiting === 5) everybodyIsHere(); await start; return "allow"; };
    const input = { key: "copies", ...account(version, exampleBank("DE")) };
    const results = await Promise.all(Array.from({ length: 5 }, () => change("de-finance", "ReplaceAccount", input)));
    risk = async () => "allow";
    expect(results.map((r) => r.__typename)).toEqual(Array(5).fill("Saved"));
    expect((await payouts("de-finance")).version).toBe(version + 1);
  });

  it.each(["ReplaceAccount", "SetSchedule"])("%s refuses an old version, also when it is sent again, and leaves no trace", async (operation) => {
    const { version, schedule } = await payouts("ae-finance");
    const colleague = { version, schedule: schedule === "DAILY" ? "WEEKLY" : "DAILY" };
    expect((await change("ae-finance", "SetSchedule", colleague)).__typename).toBe("Saved");
    const input = { key: `late ${operation}`, ...(operation === "SetSchedule" ? { version, schedule: "MONTHLY" } : account(version, exampleBank("AE"))) };
    expect((await change("ae-finance", operation, input)).__typename).toBe("Conflict");
    expect((await change("ae-finance", operation, input)).__typename).toBe("Conflict");
    expect(await payouts("ae-finance")).toMatchObject({ version: version + 1, schedule: colleague.schedule });
    const { rows } = await asMerchant(db, `mer_ae${suffix}`, (tx) => tx.query("SELECT 1 FROM changes WHERE key = $1", [input.key]));
    expect(rows).toEqual([]);
  });

  it("does not overwrite what a colleague saved in the meantime", async () => {
    const [mine, theirs] = [await form("gb-owner", { tradingName: "Mine" }), await form("gb-owner", { supportEmail: "team@bakery.example" })];
    expect((await change("gb-owner", "SaveProfile", theirs)).__typename).toBe("Saved");
    const conflict = await change("gb-owner", "SaveProfile", mine);
    expect(conflict).toMatchObject({ __typename: "Conflict", settings: { profile: { supportEmail: "team@bakery.example", version: mine.version + 1 } } });
    const both = await Promise.all(["A", "B", "C", "D"].map(async (name) => change("gb-owner", "SaveProfile", { ...(await form("gb-owner")), tradingName: name })));
    expect(both.filter((r) => r.__typename === "Saved").length + both.filter((r) => r.__typename === "Conflict").length).toBe(4);
  });

  it("writes nothing when nothing changed", async () => {
    const before = await profile("ae-owner");
    await change("ae-owner", "SaveProfile", await form("ae-owner"));
    expect(await profile("ae-owner")).toEqual(before);
  });
});

describe("protection", () => {
  it("asks for a fresh code before anything sensitive changes", async () => {
    const { version } = await payouts("in-finance");
    expect((await change("in-finance", "ReplaceAccount", account(version, newBank), false)).__typename).toBe("StepUpRequired");
    expect((await change("in-owner", "SaveProfile", await form("in-owner", { legalName: "Other Ltd" }), false)).__typename).toBe("StepUpRequired");
    expect((await change("in-owner", "SaveProfile", await form("in-owner", { tradingName: "Chai Point" }), false)).__typename).toBe("Saved");
  });

  it("pauses payouts after the account changed, and never returns more than the ending", async () => {
    const result = await change("in-finance", "ReplaceAccount", account((await payouts("in-finance")).version, newBank));
    expect(result.settings.payouts.account).toMatchObject({ ending: "6655", status: "ACTIVE", holder: "Asha Rao" });
    expect(Date.parse(result.settings.payouts.account.pausedUntil) - clock).toBeCloseTo(24 * 3_600_000, -4);
    expect(JSON.stringify(result)).not.toContain(newBank.accountNumber);
  });

  it("sends the change to review if the risk team wants to look, or cannot be asked", async () => {
    risk = async () => "review";
    const result = await change("de-owner", "SaveProfile", await form("de-owner", { legalName: "Becker Räder GmbH" }));
    expect(result).toMatchObject({ inReview: true, settings: { profile: { legalName: "Becker Fahrräder GmbH", legalNameInReview: "Becker Räder GmbH" } } });
    risk = async () => "allow";
  });

  it("follows the role in the database, not the one a session remembers", async () => {
    expect(await change("in-viewer", "SetSchedule", { version: 1, schedule: "DAILY" })).toEqual({ __typename: "NotAllowed" });
    expect((await change("in-finance", "SaveProfile", await form("in-finance", { tradingName: "X" }))).__typename).toBe("NotAllowed");
  });

  it("runs registered operations only", async () => {
    expect((await call("in-owner", "0".repeat(64))).errors[0].message).toBe("PersistedQueryNotFound");
    const token = await signIdentity({ userId: `in-owner${suffix}`, merchantId: `mer_in${suffix}`, steppedUpAt: 0 });
    const free = await fetch(`${url}/graphql`, { method: "POST", headers: { authorization: `Bearer ${token}` }, body: JSON.stringify({ query: "{ settings { merchant { id } } }" }) });
    expect(((await free.json()) as Json).errors[0].message).toBe("PersistedQueryOnly");
    expect((await fetch(`${url}/graphql`, { method: "POST", body: "{}" })).status).toBe(401);
  });

  it("keeps the details of unexpected failures to itself", async () => {
    risk = async () => { throw new Error("cannot log in to 10.0.0.7"); };
    const answer = await call("de-owner", "SaveProfile", { key: "fails", ...(await form("de-owner", { legalName: "Neu GmbH" })) });
    risk = async () => "allow";
    expect(answer.errors[0].extensions.code).toBe("INTERNAL");
    expect(JSON.stringify(answer)).not.toContain("10.0.0.7");
  });

  it("accepts an identity for one minute", async () => {
    const header = `Bearer ${await signIdentity({ userId: "a", merchantId: "b", steppedUpAt: 0 })}`;
    expect(await verifyIdentity(header)).toEqual({ userId: "a", merchantId: "b", steppedUpAt: 0 });
    vi.useFakeTimers({ now: Date.now() + 70_000, toFake: ["Date"] });
    expect(await verifyIdentity(header)).toBeNull();
    vi.useRealTimers();
  });

  it("keeps merchants apart in the database, even for a query without WHERE", async () => {
    const seen = await asMerchant(db, `mer_us${suffix}`, (tx) => tx.query("SELECT merchant_id FROM profiles"));
    expect(seen.rows).toEqual([{ merchant_id: `mer_us${suffix}` }]);
    expect((await db.query("SELECT * FROM payouts")).rows).toEqual([]);
    const written = await asMerchant(db, `mer_us${suffix}`, (tx) => tx.query("UPDATE payouts SET holder = 'x' WHERE merchant_id = $1", [`mer_gb${suffix}`]));
    expect(written.rowCount).toBe(0);
  });

  it("refuses a database role that would see everything", async () => {
    await expect(requireRowLevelSecurity(db)).resolves.toBeUndefined();
    const superuser = { query: async () => ({ rows: [{ bypasses: true }] }) };
    await expect(requireRowLevelSecurity(superuser as never)).rejects.toThrow("bypasses row-level security");
  });

  it("does not let anybody rewrite the audit trail", async () => {
    for (const sql of ["UPDATE changes SET actor = actor", "DELETE FROM changes", "TRUNCATE changes"]) {
      await expect(asMerchant(db, `mer_in${suffix}`, (tx) => tx.query(sql))).rejects.toThrow("audit trail");
    }
  });
});

describe("secrets", () => {
  const bankOf = (country: string) => asMerchant(db, `mer_${country}${suffix}`, async (tx) =>
    (await tx.query("SELECT o.bank, m.data_key, m.key_id FROM payouts o JOIN merchants m ON m.id = o.merchant_id")).rows[0]);

  it("are unreadable in the database, and useless when copied to another merchant", async () => {
    const [mine, other] = [await bankOf("in"), await bankOf("gb")];
    expect(mine.bank.toString("latin1")).not.toContain(newBank.accountNumber);
    const key = keyring.open(`mer_in${suffix}`, mine.data_key, mine.key_id);
    expect(JSON.parse(decrypt(key, mine.bank, `mer_in${suffix}/bank`).toString())).toEqual(newBank);
    expect(() => decrypt(key, mine.bank, `mer_gb${suffix}/bank`)).toThrow();
    expect(() => keyring.open(`mer_in${suffix}`, other.data_key, other.key_id)).toThrow();
    const damaged = Buffer.from(mine.bank); damaged[30]! ^= 1;
    expect(() => decrypt(key, damaged, `mer_in${suffix}/bank`)).toThrow();
  });

  it("stay readable after the master key is replaced", async () => {
    const ids = Object.keys(COUNTRIES).map((c) => `mer_${c.toLowerCase()}${suffix}`);
    expect(await rotateKeys(db, keyring, ids)).toBe(ids.length);
    expect(await rotateKeys(db, keyring, ids)).toBe(0);
    const { bank, data_key, key_id } = await bankOf("in");
    expect(key_id).toBe("new");
    expect(decrypt(keyring.open(`mer_in${suffix}`, data_key, key_id), bank, `mer_in${suffix}/bank`).toString()).toContain("9988776655");
  });

  it("never encrypts the same text to the same bytes", () => {
    const key = randomBytes(32);
    expect(encrypt(key, "a", "c")).not.toEqual(encrypt(key, "a", "c"));
    expect(() => new Keyring("short=YWJj")).toThrow("MASTER_KEYS");
  });
});

describe("authenticator codes", () => {
  it("match RFC 6238", () => {
    const secret = Buffer.from("12345678901234567890");
    expect([59, 1111111109, 1234567890, 20000000000].map((t) => codeAt(secret, Math.floor(t / 30)))).toEqual(["287082", "081804", "005924", "353130"]);
    expect(matchStep(secret, "287082", 59_000 + 30_000)).toBe(1);
    expect(matchStep(secret, "287082", 59_000 + 90_000)).toBeNull();
  });

  const enter = async (user: string, code: string) => {
    const token = await signIdentity({ userId: user + suffix, merchantId: `mer_${user.slice(0, 2)}${suffix}`, steppedUpAt: 0 });
    return ((await (await fetch(`${url}/step-up`, { method: "POST", headers: { authorization: `Bearer ${token}` }, body: JSON.stringify({ code }) })).json()) as Json).result;
  };

  it("work once", async () => {
    const code = demoCode(`gb-owner${suffix}`, clock);
    expect([await enter("gb-owner", code), await enter("gb-owner", code)]).toEqual(["ok", "wrong"]);
  });

  it("lock after five wrong ones, also for the right one, and open again later", async () => {
    const right = () => demoCode(`gb-finance${suffix}`, clock);
    const wrong = right() === "000000" ? "111111" : "000000";
    expect(await Promise.all([1, 2, 3, 4, 5].map(() => enter("gb-finance", wrong)))).toEqual(expect.arrayContaining(["locked"]));
    expect(await enter("gb-finance", right())).toBe("locked");
    clock += 16 * 60_000;
    expect(await enter("gb-finance", right())).toBe("ok");
  });
});
