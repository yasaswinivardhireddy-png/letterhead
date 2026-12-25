import { type CountryRules, identifier, text } from "../rules.ts";

export const GB: CountryRules = {
  code: "GB",
  currency: "GBP",
  confirmEveryMonths: 12,
  // https://www.gov.uk/get-information-about-a-company
  taxId: identifier("taxId", "field.taxId.GB", "SC123456", /^(\d{8}|[A-Z]{2}\d{6})$/),
  address: [
    text("line1", "field.line1", "12 Baker Street", { autocomplete: "address-line1" }),
    text("line2", "field.line2", "Flat 4", { autocomplete: "address-line2", optional: true }),
    text("city", "field.city", "London", { autocomplete: "address-level2" }),
    identifier("postalCode", "field.postalCode", "W1U 3BU", /^[A-Z]{1,2}\d[A-Z\d]?\d[A-Z]{2}$/, undefined, { autocomplete: "postal-code" }),
  ],
  // https://www.vocalink.com/tools/modulus-checking/ (the check needs their table of weights, which is not included)
  bank: [
    identifier("sortCode", "field.sortCode", "20-00-00", /^\d{6}$/, undefined, { numeric: true }),
    identifier("accountNumber", "field.accountNumber", "55779911", /^\d{8}$/, undefined, { numeric: true }),
  ],
};
