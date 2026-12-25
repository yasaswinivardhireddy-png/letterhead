import { type ButtonHTMLAttributes, type ReactNode, useEffect, useId, useRef } from "react";

export { type Form, type FormOptions, useForm } from "./use-form.ts";

interface FieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  hint?: string | undefined;
  error?: string | undefined;
  autoComplete?: string | undefined;
  /** For identifiers: read left to right in every language, and no spelling correction. */
  code?: boolean;
  numeric?: boolean | undefined;
  type?: "text" | "email";
  optional?: string | undefined;
}

export function TextField({ id, label, value, onChange, onBlur, hint, error, autoComplete, code, numeric, type = "text", optional }: FieldProps) {
  const described = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined;
  return (
    <div className="k-field">
      <label className="k-label" htmlFor={id}>{label}{optional && <span className="k-hint"> {optional}</span>}</label>
      {hint && <p className="k-hint" id={`${id}-hint`}>{hint}</p>}
      <input
        id={id} name={id} type={type} className={code ? "k-input k-code" : "k-input"} value={value}
        onChange={(event) => onChange(event.target.value)} onBlur={onBlur}
        autoComplete={autoComplete ?? "off"} inputMode={numeric ? "numeric" : undefined} spellCheck={code ? false : undefined}
        aria-required={!optional} aria-invalid={error ? true : undefined} aria-describedby={described}
      />
      {error && <p className="k-error" id={`${id}-error`}>{error}</p>}
    </div>
  );
}

export function Choices({ legend, name, value, options, onChange }: {
  legend: string; name: string; value: string; options: { value: string; label: string }[]; onChange: (value: string) => void;
}) {
  return (
    <fieldset className="k-field">
      <legend className="k-label">{legend}</legend>
      {options.map((option) => (
        <label className="k-choice" key={option.value}>
          <input type="radio" name={name} value={option.value} checked={option.value === value} onChange={() => onChange(option.value)} />
          {option.label}
        </label>
      ))}
    </fieldset>
  );
}

/** While busy the button keeps the focus and says so. `disabled` would drop the focus to the top of the page. */
export function Button({ busy, kind, children, onClick, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { busy?: boolean; kind?: "quiet" }) {
  return (
    <button type="button" className="k-button" data-kind={kind} aria-disabled={busy || undefined} {...rest}
      onClick={(event) => (busy ? event.preventDefault() : onClick?.(event))}>
      {children}
    </button>
  );
}

/** Takes the focus when it appears, so keyboard and screen reader users land on what to fix. */
export function ErrorSummary({ title, errors, attempt }: { title: string; errors: { id: string; text: string }[]; attempt: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const heading = useId();
  // biome-ignore lint/correctness/useExhaustiveDependencies: every failed attempt moves the focus again
  useEffect(() => ref.current?.focus(), [attempt]);
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset groups inputs, this is a list of links to them
    <div className="k-summary" ref={ref} tabIndex={-1} role="group" aria-labelledby={heading}>
      <h2 id={heading}>{title}</h2>
      <ul>
        {errors.map(({ id, text }) => (
          <li key={id}>
            <a href={`#${id}`} onClick={(event) => { event.preventDefault(); document.getElementById(id)?.focus(); }}>{text}</a>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Notice({ tone, children }: { tone?: "good" | "warn" | "bad"; children: ReactNode }) {
  return <div className="k-notice" data-tone={tone}>{children}</div>;
}

/** Always in the page, because screen readers only announce changes inside a region they already know. */
export function Announcer({ children }: { children: ReactNode }) {
  return <div role="status">{children}</div>;
}

/** The browser's own modal dialog: it traps the focus, closes on Escape and gives the focus back. */
export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const heading = useId();
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog className="k-dialog" ref={ref} aria-labelledby={heading} onCancel={(event) => { event.preventDefault(); onClose(); }}>
      <h2 id={heading}>{title}</h2>
      {children}
    </dialog>
  );
}
