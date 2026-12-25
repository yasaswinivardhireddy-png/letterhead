import type { FieldRule, Problems } from "@letterhead/core";
import type { I18n } from "@letterhead/i18n";
import { ErrorSummary, type Form, TextField } from "@letterhead/kit";
import { type CommonKey, useI18n } from "./root.tsx";

/** An input for one rule of a country: label, example, keyboard, autocompletion and error text all come from the rule. */
export function RuleField({ rule, form, onBlur }: { rule: FieldRule; form: Form<Problems[string]>; onBlur?: () => void }) {
  const { t } = useI18n();
  const problem = form.problems[rule.id];
  const identifier = rule.check("?") !== null && rule.id !== "supportEmail";
  return (
    <TextField
      id={rule.id} label={t(rule.label as CommonKey)} value={form.values[rule.id] ?? ""} code={identifier || rule.id === "supportEmail"} numeric={rule.numeric}
      type={rule.id === "supportEmail" ? "email" : "text"} autoComplete={rule.autocomplete} optional={rule.optional ? t("optional") : undefined}
      hint={identifier ? t("example", { value: rule.example }) : undefined} error={problem && describe(t, rule, problem)}
      onChange={(value) => form.set(rule.id, value)} onBlur={() => { form.blur(rule.id); onBlur?.(); }}
    />
  );
}

export function RuleErrors({ rules, form }: { rules: FieldRule[]; form: Form<Problems[string]> }) {
  const { t } = useI18n();
  const wrong = rules.filter((rule) => form.problems[rule.id]);
  if (!wrong.length || !form.attempt) return null;
  return <ErrorSummary attempt={form.attempt} title={t("errors.title", { count: wrong.length })}
    errors={wrong.map((rule) => ({ id: rule.id, text: describe(t, rule, form.problems[rule.id]!) }))} />;
}

const describe = (t: I18n<CommonKey>["t"], rule: FieldRule, problem: Problems[string]): string =>
  t(`problem.${problem}`, { label: t(rule.label as CommonKey), example: rule.example });
