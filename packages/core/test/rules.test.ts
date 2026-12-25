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
      ["AE iban", "DE taxId", "DE iban", "IN taxId", "US routingNumber"]);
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

it("reports each problem at its field", () => {
  const { bank } = COUNTRIES.US!;
  expect(checkFields(bank, { routingNumber: "021000022", accountNumber: "" })).toEqual({ routingNumber: "checksum", accountNumber: "required" });
  expect(normalise(bank, { routingNumber: " 0210-00021 ", accountNumber: "123 456" })).toEqual({ routingNumber: "021000021", accountNumber: "123456" });
});
