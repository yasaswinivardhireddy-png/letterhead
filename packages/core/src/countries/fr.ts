import { isFrenchVatId, isIban } from "../checksums.ts";
import { type CountryRules, identifier, text } from "../rules.ts";

export const FR: CountryRules = {
  code: "FR",
  currency: "EUR",
  confirmEveryMonths: 12,
  // https://bofip.impots.gouv.fr/bofip/1149-PGP.html/identifiant=BOI-TVA-DECLA-20-10-20-20220216 (§ 120)
  // https://www.data.gouv.fr/datasets/numeros-de-tva-intracommunautaire-francais (all valid numbers: some keys have letters, never I or O)
  // The number in § 120 has wrong check digits. This example is from AFNOR XP Z12-012, annex B: https://fnfe-mpe.org/ressources/
  taxId: identifier("taxId", "field.taxId.FR", "FR88100000009", /^FR[\dA-HJ-NP-Z]{2}\d{9}$/, isFrenchVatId),
  address: [
    text("line1", "field.line1", "25 rue des Fleurs", { autocomplete: "address-line1" }),
    text("line2", "field.line2", "Bâtiment Jonquille", { autocomplete: "address-line2", optional: true }),
    text("city", "field.city", "Libourne", { autocomplete: "address-level2" }),
    // https://www.upu.int/UPU/media/upu/PostalEntitiesFiles/addressingUnit/fraEn.pdf
    identifier("postalCode", "field.postalCode", "33500", /^\d{5}$/, undefined, { autocomplete: "postal-code", numeric: true }),
  ],
  // https://www.swift.com/sites/default/files/files/iban-registry_4.pdf (the account number can have letters)
  bank: [identifier("iban", "field.iban", "FR14 2004 1010 0505 0001 3M02 606", /^FR\d{12}[A-Z\d]{11}\d{2}$/, isIban)],
};
