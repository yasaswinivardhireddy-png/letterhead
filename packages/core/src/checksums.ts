/** Check digits. Each function answers one question: could this number exist? */

/** IBAN, ISO 13616: move the first four characters to the end, read letters as numbers, remainder of 97 must be 1. */
export function isIban(value: string): boolean {
  let remainder = 0;
  for (const char of value.slice(4) + value.slice(0, 4)) {
    const digits = Number.parseInt(char, 36);
    remainder = (remainder * (digits > 9 ? 100 : 10) + digits) % 97;
  }
  return remainder === 1;
}

/** US routing number: weights 3, 7, 1. */
export function isRoutingNumber(value: string): boolean {
  const sum = [...value].reduce((total, digit, i) => total + Number(digit) * [3, 7, 1][i % 3]!, 0);
  return sum > 0 && sum % 10 === 0;
}

/** German VAT id, ISO 7064 MOD 11,10. */
export function isGermanVatId(value: string): boolean {
  let product = 10;
  for (const digit of value.slice(2, 10)) {
    const sum = (Number(digit) + product) % 10 || 10;
    product = (2 * sum) % 11;
  }
  return (11 - product) % 10 === Number(value[10]);
}

/**
 * French VAT id: a key of two characters, then the company number. No authority publishes how the key is made. Open-source
 * validators use these two formulas, and all 4,867,453 valid numbers follow them (list in countries/fr.ts, December 2026).
 */
export function isFrenchVatId(value: string): boolean {
  const company = Number(value.slice(4));
  if (company === 0) return false;
  if (/^FR\d\d/.test(value)) return (12 + 3 * company) % 97 === Number(value.slice(2, 4));
  const alphabet = "0123456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  const [first, second] = [alphabet.indexOf(value[2]!), alphabet.indexOf(value[3]!)];
  const key = first < 10 ? 24 * first + second - 10 : 34 * first + second - 100;
  return (company + 1 + Math.floor(key / 11)) % 11 === key % 11;
}
/** Indian GSTIN: base 36, weights 1 and 2, digits of each product added up. */
export function isGstin(value: string): boolean {
  const alphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const sum = [...value.slice(0, 14)].reduce((total, char, i) => {
    const product = alphabet.indexOf(char) * ((i % 2) + 1);
    return total + Math.floor(product / 36) + (product % 36);
  }, 0);
  return alphabet[(36 - (sum % 36)) % 36] === value[14];
}
