import { useState } from "react";

type Values = Record<string, string>;

export interface FormOptions<Problem> {
  initial: Values;
  check: (values: Values) => Record<string, Problem>;
  /** Where unsaved input lives outside the component, so it survives if the component is replaced after a crash. */
  draft?: Values;
  /** Fields that must not be kept in the draft, such as account numbers. */
  secret?: string[];
  validateOnBlur?: boolean;
}

export interface Form<Problem> {
  values: Values;
  problems: Record<string, Problem>;
  /** Number of failed attempts to submit. */
  attempt: number;
  set: (field: string, value: string) => void;
  blur: (field: string) => void;
  /** Checks everything. Returns the values if they are fine, otherwise shows the problems. */
  submit: () => Values | null;
  reject: (problems: Record<string, Problem>) => void;
  reset: (values: Values) => void;
}

export function useForm<Problem>({ initial, check, draft = {}, secret = [], validateOnBlur = false }: FormOptions<Problem>): Form<Problem> {
  const [values, setValues] = useState<Values>(() => ({ ...initial, ...draft }));
  const [problems, setProblems] = useState<Record<string, Problem>>({});
  const [attempt, setAttempt] = useState(0);
  const reject = (found: Record<string, Problem>) => { setProblems(found); setAttempt((n) => n + 1); };
  const without = (field: string) => Object.fromEntries(Object.entries(problems).filter(([id]) => id !== field)) as Record<string, Problem>;
  return {
    values, problems, attempt, reject,
    set(field, value) {
      setValues((current) => ({ ...current, [field]: value }));
      if (!secret.includes(field)) draft[field] = value;
      if (field in problems && !(field in check({ ...values, [field]: value }))) setProblems(without(field));
    },
    blur(field) {
      if (!validateOnBlur || !values[field]) return;
      const problem = check(values)[field];
      setProblems(problem ? { ...problems, [field]: problem } : without(field));
    },
    submit() {
      const found = check(values);
      if (Object.keys(found).length) { reject(found); return null; }
      setProblems({});
      return values;
    },
    reset(next) {
      for (const field of Object.keys(draft)) delete draft[field];
      setValues(next);
      setProblems({});
    },
  };
}
