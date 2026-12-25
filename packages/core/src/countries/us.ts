import { isRoutingNumber } from "../checksums.ts";
import { type CountryRules, identifier, text } from "../rules.ts";

export const US: CountryRules = {
  code: "US",
  currency: "USD",
  confirmEveryMonths: 12,
  // https://www.irs.gov/businesses/employer-identification-number
  taxId: identifier("taxId", "field.taxId.US", "12-3456789", /^\d{9}$/, undefined, { numeric: true }),
  address: [
    text("line1", "field.line1", "510 Townsend Street", { autocomplete: "address-line1" }),
    text("line2", "field.line2", "Suite 200", { autocomplete: "address-line2", optional: true }),
    text("city", "field.city", "San Francisco", { autocomplete: "address-level2" }),
    identifier("region", "field.region.US", "CA", /^[A-Z]{2}$/, undefined, { autocomplete: "address-level1" }),
    identifier("postalCode", "field.postalCode.US", "94103", /^\d{5}(\d{4})?$/, undefined, { autocomplete: "postal-code", numeric: true }),
  ],
  // https://www.aba.com/about-us/routing-number
  bank: [
    identifier("routingNumber", "field.routingNumber", "021000021", /^\d{9}$/, isRoutingNumber, { numeric: true }),
    identifier("accountNumber", "field.accountNumber", "000123456789", /^\d{4,17}$/, undefined, { numeric: true }),
  ],
};
