import { AE } from "./countries/ae.ts";
import { DE } from "./countries/de.ts";
import { FR } from "./countries/fr.ts";
import { GB } from "./countries/gb.ts";
import { IN } from "./countries/in.ts";
import { US } from "./countries/us.ts";
import { type CountryRules, type FieldRule, text } from "./rules.ts";

export * from "./rules.ts";

export const COUNTRIES: Record<string, CountryRules> = { AE, DE, FR, GB, IN, US };

export function rulesFor(country: string): CountryRules {
  const rules = COUNTRIES[country];
  if (!rules) throw new Error(`no rules for country '${country}'`);
  return rules;
}

/** Fields that are the same everywhere. */
export const NAMES: FieldRule[] = [
  text("legalName", "field.legalName", "Chai Point Private Limited", { autocomplete: "organization" }),
  text("tradingName", "field.tradingName", "Chai Point", { maxLength: 60 }),
  text("supportEmail", "field.supportEmail", "help@chaipoint.example", {
    autocomplete: "email", maxLength: 254, normalise: (value) => value.trim(),
    check: (value) => (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value) ? null : "format"),
  }),
];
export const ACCOUNT_HOLDER = text("holder", "field.holder", "Chai Point Private Limited", { autocomplete: "name", maxLength: 70 });

export const SCHEDULES = ["DAILY", "WEEKLY", "MONTHLY"] as const;
export type Schedule = (typeof SCHEDULES)[number];
