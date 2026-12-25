import { isGstin } from "../checksums.ts";
import { type CountryRules, identifier, text } from "../rules.ts";

export const IN: CountryRules = {
  code: "IN",
  currency: "INR",
  confirmEveryMonths: 12,
  // https://tutorial.gst.gov.in/userguide/registration/index.htm
  taxId: identifier("taxId", "field.taxId.IN", "27AAPFU0939F1ZV", /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[\dA-Z]$/, isGstin),
  address: [
    text("line1", "field.line1", "4th Floor, 80 Feet Road", { autocomplete: "address-line1" }),
    text("line2", "field.line2", "Koramangala", { autocomplete: "address-line2", optional: true }),
    text("city", "field.city", "Bengaluru", { autocomplete: "address-level2" }),
    text("region", "field.region", "Karnataka", { autocomplete: "address-level1" }),
    identifier("postalCode", "field.postalCode.IN", "560034", /^[1-9]\d{5}$/, undefined, { autocomplete: "postal-code", numeric: true }),
  ],
  // https://www.rbi.org.in/Scripts/IFSCMICRDetails.aspx
  bank: [
    identifier("ifsc", "field.ifsc", "HDFC0000261", /^[A-Z]{4}0[A-Z\d]{6}$/),
    identifier("accountNumber", "field.accountNumber", "50100123456789", /^\d{9,18}$/, undefined, { numeric: true }),
  ],
};
