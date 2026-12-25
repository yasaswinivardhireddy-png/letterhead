import { type Node, type Value, format, parse } from "./format.ts";

export type { Value } from "./format.ts";

/** `en-XA` is not a language. It wraps and accents every message, so text that was never translated stands out. */
export const LOCALES = ["en", "de", "hi", "ar"] as const;
export type Locale = (typeof LOCALES)[number] | "en-XA";
export const LANGUAGE_NAMES: Record<(typeof LOCALES)[number], string> = { en: "English", de: "Deutsch", hi: "हिन्दी", ar: "العربية" };

export const isLocale = (value: string): value is Locale => value === "en-XA" || (LOCALES as readonly string[]).includes(value);
export const direction = (locale: Locale): "rtl" | "ltr" => (locale === "ar" ? "rtl" : "ltr");
/** Arabic text uses Latin digits here, because account numbers and codes next to it do too. */
const intl = (locale: Locale): string => ({ en: "en-GB", de: "de-DE", hi: "hi-IN", ar: "ar-AE-u-nu-latn", "en-XA": "en-GB" })[locale];

export type Messages = Record<string, string>;

export interface I18n<K extends string = string> {
  locale: Locale;
  t: (key: K, values?: Record<string, Value>) => string;
  /** Like `t`, but `<b>…</b>` in the message becomes whatever `tag` returns for "b". */
  rich: <T>(key: K, values: Record<string, Value>, tag: (name: string, children: (string | T)[], index: number) => T) => (string | T)[];
}

export function createI18n<K extends string>(locale: Locale, messages: Record<K, string>): I18n<K> {
  const parsed = new Map<K, Node[]>();
  const nodes = (key: K): Node[] => {
    let found = parsed.get(key);
    if (!found) {
      const message = messages[key];
      if (message === undefined) throw new Error(`no message '${key}'`);
      found = locale === "en-XA" ? ["⟦", ...accent(parse(message)), "⟧"] : parse(message);
      parsed.set(key, found);
    }
    return found;
  };
  return {
    locale,
    t: (key, values = {}) => format<string>(nodes(key), intl(locale), values, (_, children) => children.join("")).join(""),
    rich: (key, values, tag) => format(nodes(key), intl(locale), values, tag),
  };
}

const ACCENTS: Record<string, string> = { a: "à", e: "é", i: "î", o: "ö", u: "û", A: "Å", E: "É", I: "Î", O: "Ø", U: "Û", n: "ñ", c: "ç" };

function accent(nodes: Node[]): Node[] {
  return nodes.map((node): Node => {
    if (typeof node === "string") return node.replace(/[aeiouncAEIOU]/g, (char) => ACCENTS[char]!);
    if ("tag" in node) return { ...node, children: accent(node.children) };
    if ("options" in node) return { ...node, options: Object.fromEntries(Object.entries(node.options).map(([k, v]) => [k, accent(v)])) };
    return node;
  });
}
