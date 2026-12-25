/** What every country has to define. The browser and the API run the same rules, so they cannot disagree. */

export type Problem = "required" | "format" | "checksum" | "tooLong";
export type Values = Record<string, string>;
export type Problems = Record<string, Problem>;

export interface FieldRule {
  id: string;
  /** Message id of the label. Every language has to define it. */
  label: string;
  /** A valid value. Shown as a hint and used by the tests. */
  example: string;
  maxLength: number;
  optional?: boolean;
  /** Token for the HTML autocomplete attribute, so browsers can fill in the field. */
  autocomplete?: string;
  numeric?: boolean;
  /** Turns what people type into what is stored, for example by removing spaces and dashes. */
  normalise: (value: string) => string;
  check: (value: string) => "format" | "checksum" | null;
}

export interface CountryRules {
  code: string;
  currency: string;
  /** How often a merchant has to confirm that the details are still right. Illustrative, not legal advice. */
  confirmEveryMonths: number;
  taxId: FieldRule;
  address: FieldRule[];
  bank: FieldRule[];
}

export const trim = (value: string): string => value.trim().replace(/\s+/g, " ");
export const compact = (value: string): string => value.replace(/[\s.-]/g, "").toUpperCase();

export function text(id: string, label: string, example: string, more: Partial<FieldRule> = {}): FieldRule {
  return { id, label, example, maxLength: 100, normalise: trim, check: () => null, ...more };
}

/** An identifier with a fixed pattern and, optionally, check digits that catch typing mistakes. */
export function identifier(id: string, label: string, example: string, pattern: RegExp,
  checksum: (value: string) => boolean = () => true, more: Partial<FieldRule> = {}): FieldRule {
  return {
    id, label, example, maxLength: 40, normalise: compact, ...more,
    check: (value) => (!pattern.test(value) ? "format" : checksum(value) ? null : "checksum"),
  };
}

export function normalise(rules: FieldRule[], values: Values): Values {
  return Object.fromEntries(rules.map((rule) => [rule.id, rule.normalise(values[rule.id] ?? "")]));
}

export function checkField(rule: FieldRule, value: string): Problem | null {
  const clean = rule.normalise(value);
  if (!clean) return rule.optional ? null : "required";
  return clean.length > rule.maxLength ? "tooLong" : rule.check(clean);
}

export function checkFields(rules: FieldRule[], values: Values): Problems {
  const problems: Problems = {};
  for (const rule of rules) {
    const problem = checkField(rule, values[rule.id] ?? "");
    if (problem) problems[rule.id] = problem;
  }
  return problems;
}
