/** Fictional merchants, one per country with three users each, so everything can be tried out. */
import { createHash } from "node:crypto";
import { COUNTRIES, NAMES, normalise } from "@letterhead/core";
import { type Db, asMerchant } from "@letterhead/node/db";
import { type Keyring, encrypt } from "./secrets.ts";
import { codeAt, currentStep } from "./totp.ts";

const PEOPLE: Record<string, [string, string, string]> = {
  AE: ["Mariam Al Suwaidi", "Yusuf Rahman", "Layla Haddad"], DE: ["Jonas Becker", "Mira Vogel", "Emre Kaya"], FR: ["Camille Laurent", "Hugo Moreau", "Inès Benali"],
  GB: ["Olivia Grant", "Sam Patel", "Noah Reid"], IN: ["Asha Rao", "Vikram Shetty", "Neha Kulkarni"], US: ["Maria Lopez", "Ben Carter", "Grace Kim"],
};
const BUSINESS: Record<string, [string, string]> = {
  AE: ["Marina Perfumes LLC", "Marina Perfumes"], DE: ["Becker Fahrräder GmbH", "Becker Bikes"], FR: ["Savonnerie des Trois Lunes SARL", "Savonnerie des Trois Lunes"],
  GB: ["Grant & Reid Bakery Ltd", "Grant & Reid"], IN: ["Chai Point Private Limited", "Chai Point"], US: ["Lopez Ceramics LLC", "Lopez Ceramics"],
};
const ROLES = ["OWNER", "FINANCE", "VIEWER"] as const;

export const demoUsers = (countries: string[] = Object.keys(COUNTRIES)) => countries.flatMap((country) => ROLES.map((role, i) => ({
  userId: `${country.toLowerCase()}-${role.toLowerCase()}`, merchantId: `mer_${country.toLowerCase()}`, country, role,
  name: PEOPLE[country]?.[i] ?? `${country} ${role.toLowerCase()}`, business: BUSINESS[country]?.[1] ?? `Shop ${country}` })));

const demoSecret = (userId: string): Buffer => createHash("sha1").update(`demo/${userId}`).digest();
export const demoCode = (userId: string, now = Date.now()): string => codeAt(demoSecret(userId), currentStep(now));

/** Adds the demo merchants that do not exist yet. `suffix` gives tests merchants of their own. */
export async function seedDemo(db: Db, keyring: Keyring, countries: string[] = Object.keys(COUNTRIES), suffix = ""): Promise<void> {
  for (const country of countries) {
    const rules = COUNTRIES[country]!;
    const merchantId = `mer_${country.toLowerCase()}${suffix}`;
    const [legalName, tradingName] = BUSINESS[country] ?? [`Shop ${country} Ltd`, `Shop ${country}`];
    await asMerchant(db, merchantId, async (tx) => {
      const { key, sealed, keyId } = keyring.newDataKey(merchantId);
      const added = await tx.query("INSERT INTO merchants VALUES ($1, $2, $3, $4, now() - $5 * interval '1 month' + interval '20 days') ON CONFLICT DO NOTHING",
        [merchantId, country, sealed, keyId, rules.confirmEveryMonths]);
      if (!added.rowCount) return;
      const examples = (fields: typeof rules.address) => normalise(fields, Object.fromEntries(fields.map((f) => [f.id, f.example])));
      const names = { ...examples(NAMES), legalName, tradingName, supportEmail: `help@${tradingName.toLowerCase().replace(/[^a-z]+/g, "")}.example` };
      const taxId = rules.taxId.normalise(rules.taxId.example);
      const bank = examples(rules.bank);
      await tx.query(`INSERT INTO profiles (merchant_id, legal_name, trading_name, support_email, address, tax_id, tax_id_ending) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [merchantId, names.legalName, names.tradingName, names.supportEmail, examples(rules.address), encrypt(key, taxId, `${merchantId}/tax-id`), taxId.slice(-4)]);
      await tx.query(`INSERT INTO payouts (merchant_id, schedule, holder, bank, ending, status) VALUES ($1, 'WEEKLY', $2, $3, $4, 'ACTIVE')`,
        [merchantId, names.legalName, encrypt(key, JSON.stringify(bank), `${merchantId}/bank`), bank[rules.bank.at(-1)!.id]!.slice(-4)]);
      for (const user of demoUsers([country])) {
        const id = user.userId + suffix;
        await tx.query("INSERT INTO users (id, merchant_id, name, role, totp_secret) VALUES ($1, $2, $3, $4, $5)",
          [id, merchantId, user.name, user.role, encrypt(key, demoSecret(id), `${id}/totp`)]);
      }
    });
  }
}

if (import.meta.main) console.log(demoCode(process.argv[2] ?? "in-owner"));
