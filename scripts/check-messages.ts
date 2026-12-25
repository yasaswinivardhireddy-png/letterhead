/**
 * Checks every translation. Fails if a language misses a message, a placeholder, a tag or a plural form, if a text was
 * left in English, or if our small formatter and the official ICU parser disagree about a message.
 */
import { readFileSync } from "node:fs";
import { LOCALES, type Messages } from "@letterhead/i18n";
import { type Node, parse } from "../packages/i18n/src/format.ts";
import { type MessageFormatElement, TYPE, parse as parseIcu } from "@formatjs/icu-messageformat-parser";

const FOLDERS = ["packages/sdk/messages", "apps/profile/messages", "apps/payouts/messages", "apps/shell/messages"];
/** Names and codes that are the same in every language. */
const SAME = new Set(["Letterhead"]);
const TYPES: Record<number, string> = { [TYPE.argument]: "text", [TYPE.number]: "number", [TYPE.date]: "date", [TYPE.plural]: "plural", [TYPE.select]: "select", [TYPE.tag]: "tag" };

/** Placeholders with their types, sorted. Plural options are collected separately, because they differ by language. */
function official(elements: MessageFormatElement[], plurals: string[][] = []): { parts: Set<string>; plurals: string[][] } {
  const parts = new Set<string>();
  for (const element of elements) {
    if (element.type === TYPE.literal || element.type === TYPE.pound) continue;
    parts.add(`${element.value}: ${TYPES[element.type]}`);
    if (element.type === TYPE.plural) plurals.push(Object.keys(element.options));
    const inner = element.type === TYPE.tag ? [element.children] : "options" in element ? Object.values(element.options).map((o) => o.value) : [];
    for (const children of inner) for (const part of official(children, plurals).parts) parts.add(part);
  }
  return { parts, plurals };
}
function ours(nodes: Node[]): Set<string> {
  return new Set(nodes.flatMap((node): string[] => {
    if (typeof node === "string" || "hash" in node) return [];
    if ("tag" in node) return [`${node.tag}: tag`, ...ours(node.children)];
    return [`${node.arg}: ${node.type ?? "text"}`, ...("options" in node ? Object.values(node.options).flatMap((o) => [...ours(o)]) : [])];
  }));
}
const list = (parts: Set<string>): string => [...parts].sort().join(", ");

export function check(messages: Record<string, Messages>): string[] {
  const problems: string[] = [];
  const source = messages.en!;
  for (const locale of LOCALES) {
    const translated = messages[locale] ?? {};
    for (const key of new Set([...Object.keys(source), ...Object.keys(translated)])) {
      const [en, text] = [source[key], translated[key]];
      const wrong = (what: string) => problems.push(`${locale} ${key}: ${what}`);
      if (en === undefined || text === undefined) { wrong(en === undefined ? "does not exist in English" : "is missing"); continue; }
      try {
        const { parts, plurals } = official(parseIcu(text));
        if (list(parts) !== list(official(parseIcu(en)).parts)) wrong(`uses {${list(parts)}}, English uses {${list(official(parseIcu(en)).parts)}}`);
        if (list(parts) !== list(ours(parse(text)))) wrong("is read differently by our formatter");
        const needed = new Intl.PluralRules(locale).resolvedOptions().pluralCategories;
        for (const forms of plurals) for (const form of needed) if (!forms.includes(form)) wrong(`has no plural form '${form}'`);
        for (const part of parts) if (/^(date|at): text$/.test(part)) wrong(`prints {${part.split(":")[0]}} as raw data, use {date, date}`);
      } catch (error) { wrong(String(error)); continue; }
      if (locale !== "en" && text === en && !SAME.has(text)) wrong("is still in English");
    }
  }
  return problems;
}

if (import.meta.main) {
  let count = 0;
  const problems = FOLDERS.flatMap((folder) => {
    const messages = Object.fromEntries(LOCALES.map((locale) => [locale, JSON.parse(readFileSync(`${folder}/${locale}.json`, "utf8")) as Messages]));
    count += Object.keys(messages.en!).length;
    return check(messages).map((problem) => `${folder}: ${problem}`);
  });
  console.log(problems.length ? problems.join("\n") : `${count} messages in ${LOCALES.length} languages are complete`);
  process.exit(problems.length ? 1 : 0);
}
