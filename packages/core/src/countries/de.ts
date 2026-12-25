import { isGermanVatId, isIban } from "../checksums.ts";
import { type CountryRules, identifier, text } from "../rules.ts";

export const DE: CountryRules = {
  code: "DE",
  currency: "EUR",
  confirmEveryMonths: 24,
  // https://www.bzst.de/DE/Unternehmen/Identifikationsnummern/Umsatzsteuer-Identifikationsnummer/umsatzsteuer-identifikationsnummer_node.html
  taxId: identifier("taxId", "field.taxId.DE", "DE136695976", /^DE\d{9}$/, isGermanVatId),
  address: [
    text("line1", "field.line1", "Torstraße 10", { autocomplete: "address-line1" }),
    text("city", "field.city", "Berlin", { autocomplete: "address-level2" }),
    identifier("postalCode", "field.postalCode", "10119", /^\d{5}$/, undefined, { autocomplete: "postal-code", numeric: true }),
  ],
  // https://www.swift.com/standards/data-standards/iban-international-bank-account-number
  bank: [identifier("iban", "field.iban", "DE89 3704 0044 0532 0130 00", /^DE\d{20}$/, isIban)],
};
