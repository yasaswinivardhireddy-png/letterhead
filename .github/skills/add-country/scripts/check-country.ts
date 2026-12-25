/** Checks that a country is complete: node .github/skills/add-country/scripts/check-country.ts FR */
import { existsSync, readFileSync } from "node:fs";
import { demoUsers } from "../../../../apps/graph/src/demo.ts";
import { COUNTRIES, checkField } from "../../../../packages/core/src/index.ts";
import { LOCALES } from "../../../../packages/i18n/src/index.ts";

const code = (process.argv[2] ?? "").toUpperCase();
const file = `packages/core/src/countries/${code.toLowerCase()}.ts`;
const rules = COUNTRIES[code];
const problems: string[] = [];
const expect = (ok: boolean, problem: string): void => { if (!ok) problems.push(problem); };

if (!rules || !existsSync(file)) {
  problems.push(`${file} does not exist or is not part of COUNTRIES`);
} else {
  const source = readFileSync(file, "utf8");
  const fields = [rules.taxId, ...rules.address, ...rules.bank];
  const identifiers = fields.filter((field) => field.check("?") !== null);
  expect(/^[A-Z]{3}$/.test(rules.currency), "the currency is not an ISO 4217 code");
  expect((source.match(/https:\/\//g) ?? []).length >= 2, `${file} has to link to the sources of the tax number and the bank account`);
  for (const id of ["line1", "city"]) expect(rules.address.some((field) => field.id === id), `the address has no ${id}`);
  for (const field of fields) {
    expect(checkField(field, field.example) === null, `${field.id}: the example '${field.example}' is not valid`);
    expect(checkField(field, "") === (field.optional ? null : "required"), `${field.id}: an empty value is treated wrongly`);
    for (const locale of LOCALES) {
      const messages = JSON.parse(readFileSync(`packages/sdk/messages/${locale}.json`, "utf8")) as Record<string, string>;
      expect(field.label in messages, `${field.id}: the label '${field.label}' is missing in ${locale}`);
    }
  }
  for (const field of identifiers) {
    const value = field.normalise(field.example);
    expect(checkField(field, value.toLowerCase().split("").join(" ")) === null, `${field.id}: spaces and lower case are not accepted`);
    for (const wrong of ["0", "ABC!", value.repeat(4)]) expect(checkField(field, wrong) !== null, `${field.id}: accepts '${wrong}'`);
  }
  expect(new Set(fields.map((field) => field.id)).size === fields.length, "two fields have the same id");
  const people = demoUsers([code]);
  expect(!people.some((person) => person.business.startsWith("Shop ") || person.name.startsWith(code)), "apps/graph/src/demo.ts has no people or business for it");
}
console.log(problems.length ? `${code} is not finished:\n- ${problems.join("\n- ")}` : `${code} is complete.`);
process.exit(problems.length ? 1 : 0);
