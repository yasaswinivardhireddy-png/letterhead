import { isIban } from "../checksums.ts";
import { type CountryRules, identifier, text } from "../rules.ts";

export const AE: CountryRules = {
  code: "AE",
  currency: "AED",
  confirmEveryMonths: 12,
  // https://tax.gov.ae/en/taxes/vat.aspx
  taxId: identifier("taxId", "field.taxId.AE", "100123456700003", /^100\d{12}$/, undefined, { numeric: true }),
  // The Emirates have no postal codes, so there is no field for one.
  address: [
    text("line1", "field.line1", "Office 1204, Marina Plaza", { autocomplete: "address-line1" }),
    text("city", "field.city", "Dubai Marina", { autocomplete: "address-level2" }),
    text("region", "field.region.AE", "Dubai", { autocomplete: "address-level1" }),
  ],
  // https://www.swift.com/standards/data-standards/iban-international-bank-account-number
  bank: [identifier("iban", "field.iban", "AE07 0331 2345 6789 0123 456", /^AE\d{21}$/, isIban)],
};
