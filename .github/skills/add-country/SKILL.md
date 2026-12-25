---
name: add-country
description: 'Adds support for a new country to the merchant settings: rules for tax number, address and bank account, labels in all languages, demo data, tests and release order. Use when asked to add, support or launch a country or market, or to change the validation rules (tax id, VAT, IBAN, postal code, check digits) of an existing one. Ends with a script that checks the result.'
---

# Add a country

Rules per country are data. The browser, the API and the tests all read the same file, so a new country needs no changes to
components, API or database.

## When to Use This Skill

- "Add France", "support merchants in Japan", "we launch in Canada"
- "The VAT number check for Germany is wrong"

## Before you start

1. Read [`packages/core/src/rules.ts`](../../../packages/core/src/rules.ts) and one country with a similar structure in
   [`packages/core/src/countries/`](../../../packages/core/src/countries/). France is a good example.
2. Find a **primary source** for each format: the tax authority, the central bank, the postal service, or a standard such as
   ISO 13616. If you cannot find one, say so and stop. A guessed rule locks real merchants out.
3. Decide which number identifies a **business** for tax purposes, not a person. If some merchants do not have it, say so in
   your summary: whether to launch without them is not your decision.

If official sources contradict each other, or nobody publishes how check digits are calculated: look for a public list of
valid numbers and run your rule over all of them. A rule that rejects even one valid number is wrong. Without such a list, check
only the format, and say so.

## Steps

1. **Rules.** Create `packages/core/src/countries/<code>.ts` (two letters, lower case) and add it to `COUNTRIES` in
   `packages/core/src/index.ts`, in alphabetical order.
   - Put the link to the source above every identifier.
   - Leave out fields the country does not have. The Emirates have no postal codes, for example.
   - Accept what people type (spaces, dashes, lower case): `identifier` removes these before checking.
   - If the standard defines check digits, use them. Add new algorithms to `checksums.ts` with a sentence on how they work.
   - `example` must be valid but must not belong to a real person or business. Take it from the source, but calculate its check
     digits (examples in official documents can be wrong) and look it up in the public register.
   - `confirmEveryMonths`: 12, unless someone from Compliance decided otherwise.
2. **Labels.** The tax number always gets its own label, `field.taxId.<CODE>`, with the local abbreviation in brackets. For
   other fields, reuse the ids in `packages/sdk/messages/en.json`. If people in that country use another word (ZIP code, PIN
   code), add `field.<id>.<CODE>`. Labels are needed **in all four languages**.
3. **Demo data.** Add three people and one business to `PEOPLE` and `BUSINESS` in `apps/graph/src/demo.ts`. Made-up names only.
4. **Tests.** `packages/core/test/rules.test.ts` covers new countries by itself, but only with your example. Add values from the
   source that must be accepted and rejected, as for France. If the country has check digits, add it to the list in "exist where
   the standard defines them".
5. **Check:** `node .github/skills/add-country/scripts/check-country.ts <CODE>`, then `npm run check` and `npm test` (needs
   PostgreSQL, see the README).
6. **Release order.** Describe it in your summary: the API and both micro-frontends contain the rules, and older versions fail for
   a country they do not know. So the first merchant of that country may only exist when all three are at 100%.

## Limits

- Never loosen a test or an existing country to make a new one pass.
- Do not touch `apps/profile`, `apps/payouts` or the GraphQL schema. If a country seems to need it, stop and explain why.
- In your summary, list each rule with its source and everything you were unsure about. A person checks it before it is merged.

## Troubleshooting

| Problem | Cause |
|---|---|
| "the example of … is valid" fails | The example has wrong check digits, or `maxLength` is too small |
| "catches every single wrong digit" fails | The checksum ignores a position. Compare the weights with the standard |
| `check-messages.ts` reports "is still in English" | The label was copied. Names that are the same everywhere belong in `SAME` |
