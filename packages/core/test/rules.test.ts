import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { ACCOUNT_HOLDER, COUNTRIES, type FieldRule, NAMES, checkField, checkFields, normalise } from "../src/index.ts";

const every: [string, FieldRule][] = [
  ...[...NAMES, ACCOUNT_HOLDER].map((rule): [string, FieldRule] => ["any", rule]),
  ...Object.values(COUNTRIES).flatMap((c) => [c.taxId, ...c.address, ...c.bank].map((rule): [string, FieldRule] => [c.code, rule])),
];

describe("every field of every country", () => {
  it.each(every)("%s: the example of $id is valid", (_, rule) => {
    expect(checkField(rule, rule.example)).toBeNull();
  });

  it.each(every)("%s: normalising $id twice changes nothing, and never makes a valid value invalid", (_, rule) => {
    const once = rule.normalise(rule.example);
    expect(rule.normalise(once)).toBe(once);
    expect(checkField(rule, once)).toBeNull();
  });

  it.each(every)("%s: $id never throws, whatever people type", (_, rule) => {
    fc.assert(fc.property(fc.string({ unit: "grapheme", maxLength: 60 }), (value) => {
      expect([null, "required", "format", "checksum", "tooLong"]).toContain(checkField(rule, value));
    }));
  });
});

describe("check digits", () => {
  const checked = every.filter(([, rule]) => {
    const value = rule.normalise(rule.example);
    return [..."0123456789"].some((digit) => rule.check(value.slice(0, -1) + digit) === "checksum");
  });

  it("exist where the standard defines them", () => {
    expect(checked.map(([country, rule]) => `${country} ${rule.id}`)).toEqual(
      ["AE iban", "DE taxId", "DE iban", "FR taxId", "FR iban", "IN taxId", "US routingNumber"]);
  });

  it.each(checked)("%s: $id catches every single wrong digit", (_, rule) => {
    const value = rule.normalise(rule.example);
    for (let i = 0; i < value.length; i++) {
      if (!/\d/.test(value[i]!)) continue;
      for (const digit of "0123456789") {
        if (digit !== value[i]) expect(rule.check(value.slice(0, i) + digit + value.slice(i + 1)), `position ${i}`).not.toBeNull();
      }
    }
  });
});

describe("France", () => {
  const { taxId, bank } = COUNTRIES.FR!;

  it.each([
    "FR88100000009", "FR37200000008", "FR44111111118", "FR78500000005", // AFNOR XP Z12-012, annex B
    "FR0F391196425", // a key with a letter: https://entreprise.api.gouv.fr/catalogue/dgfip/numero_tva
    "FR90000012345", // calculated: 8,538 valid numbers start with 000
  ])("accepts the VAT id %s", (value) => expect(checkField(taxId, value)).toBeNull());

  it.each([
    ["FR31734820078", "checksum"], // BOI-TVA-DECLA-20-10-20, § 120: only shows the layout, the key would have to be 28
    ["FR0F391196452", "checksum"], // calculated, like those below: two digits swapped, behind a key with a letter
    ["FR0G391196425", "checksum"], // the wrong letter in the key
    ["FR12000000000", "checksum"], // the key is right, but nobody has this number
    ["FR8O100000009", "format"], // the letter O instead of a zero
    ["88100000009", "format"], // without the country
  ])("rejects the VAT id %s: %s", (value, problem) => expect(checkField(taxId, value)).toBe(problem));

  it("catches every single wrong digit behind a key with a letter", () => {
    const valid = "FR0F391196425";
    for (let at = 4; at < valid.length; at++) {
      for (let digit = 0; digit < 10; digit++) {
        const typed = valid.slice(0, at) + digit + valid.slice(at + 1);
        if (typed !== valid) expect(checkField(taxId, typed), typed).toBe("checksum");
      }
    }
  });

  // The whole test set of the French banks, annex 2. The accounts are made up:
  // https://www.cfonb.org/files/fichiers/20140124103034_8_5_Recommandation_RIB_IBAN_BIC_20101119_2010_10.pdf
  it.each([
    "FR51 10011 00020 1111111111U 76", "FR76 10096 18088 00012345678 44", "FR76 11749 00001 00023146704 38", "FR76 12169 00021 50797829010 76",
    "FR76 12239 00001 44644401000 14", "FR76 14889 00001 04584570311 43", "FR12 20041 00001 1000100W020 17", "FR80 30001 00106 0000A157270 06",
    "FR47 30001 00106 H3800000007 37", "FR31 40031 00001 0000308435E 92", "FR10 40031 00001 00008B499NU 15", "FR13 40978 00022 1214364V001 69",
    "FR45 40978 00022 1214361J001 25", "FR76 14006 00001 12345678901 32", "FR76 19806 00001 98765432109 26", "FR76 19906 00001 45678901234 85",
    "FR76 30004 00003 00010003658 59", "FR76 30004 00897 00000147297 26", "FR76 30004 00074 00010000569 16", "FR76 30007 00011 00019021334 41",
    "FR76 30007 00012 00016789432 16",
  ])("accepts the IBAN %s", (value) => expect(checkField(bank[0]!, value)).toBeNull());

  it.each([
    ["FR00 11749 00001 00023146704 38", "checksum"], // annex 1: before the check digits are calculated
    ["MC58 1122 2000 0101 2345 6789 030", "format"], // Monaco in the IBAN registry: the same structure, but not France
    ["FR14 2004 1010 0505 0001 3M02 60", "format"], // the example of the registry without its last digit
  ])("rejects the IBAN %s: %s", (value, problem) => expect(checkField(bank[0]!, value)).toBe(problem));
});

it("reports each problem at its field", () => {
  const { bank } = COUNTRIES.US!;
  expect(checkFields(bank, { routingNumber: "021000022", accountNumber: "" })).toEqual({ routingNumber: "checksum", accountNumber: "required" });
  expect(normalise(bank, { routingNumber: " 0210-00021 ", accountNumber: "123 456" })).toEqual({ routingNumber: "021000021", accountNumber: "123456" });
});
