/**
 * A small formatter for ICU messages: {name}, {n, number}, {d, date}, {n, plural, …}, {x, select, …} and <tags>.
 * Everything language-specific comes from the browser's own Intl. scripts/check-messages.ts checks every message
 * against the official ICU parser, so this file only has to handle what the messages really use.
 */
export type Node = string
  | { arg: string; type?: "number" | "date" }
  | { arg: string; type: "plural" | "select"; options: Record<string, Node[]> }
  | { hash: true }
  | { tag: string; children: Node[] };
export type Value = string | number | Date;

export function parse(message: string): Node[] {
  let at = 0;
  const fail = (what: string): never => { throw new SyntaxError(`${what} at ${at} in "${message}"`); };
  const space = () => { while (/\s/.test(message[at] ?? "")) at++; };
  const word = () => { space(); const start = at; while (/[^\s,{}<>]/.test(message[at] ?? "")) at++; const found = message.slice(start, at); space(); return found || fail("expected a word"); };
  const expect = (char: string) => { if (message[at] !== char) fail(`expected ${char}`); at++; };

  function argument(): Node {
    expect("{");
    const arg = word();
    if (message[at] === "}") { at++; return { arg }; }
    expect(",");
    const type = word();
    if (type === "number" || type === "date") { expect("}"); return { arg, type }; }
    if (type !== "plural" && type !== "select") return fail(`unknown type ${type}`);
    expect(",");
    space();
    const options: Record<string, Node[]> = {};
    while (message[at] !== "}") {
      const key = word();
      expect("{");
      options[key] = nodes(type === "plural");
      expect("}");
      space();
    }
    at++;
    return options.other ? { arg, type, options } : fail("missing 'other'");
  }

  function nodes(inPlural: boolean, until?: string): Node[] {
    const found: Node[] = [];
    let plain = "";
    const flush = () => { if (plain) found.push(plain); plain = ""; };
    while (at < message.length && message[at] !== "}" && !(until && message.startsWith(until, at))) {
      const char = message[at]!;
      const tag = char === "<" ? /^<([a-z]+)>/.exec(message.slice(at))?.[1] : undefined;
      if (char === "{") { flush(); found.push(argument()); }
      else if (char === "#" && inPlural) { flush(); found.push({ hash: true }); at++; }
      else if (tag) {
        flush();
        at += tag.length + 2;
        const children = nodes(inPlural, `</${tag}>`);
        if (!message.startsWith(`</${tag}>`, at)) fail(`expected </${tag}>`);
        at += tag.length + 3;
        found.push({ tag, children });
      } else { plain += char; at++; }
    }
    flush();
    return found;
  }

  const parsed = nodes(false);
  return at === message.length ? parsed : fail("unexpected }");
}

export function format<T>(nodes: Node[], locale: string, values: Record<string, Value>,
  tag: (name: string, children: (string | T)[], index: number) => T, count?: number): (string | T)[] {
  return nodes.flatMap((node, index): (string | T)[] => {
    if (typeof node === "string") return [node];
    if ("hash" in node) return [new Intl.NumberFormat(locale).format(count ?? 0)];
    if ("tag" in node) return [tag(node.tag, format(node.children, locale, values, tag, count), index)];
    const value = values[node.arg];
    if (value === undefined) throw new Error(`missing value for {${node.arg}}`);
    if ("options" in node) {
      const chosen = node.type === "select" ? node.options[String(value)]
        : node.options[`=${value}`] ?? node.options[new Intl.PluralRules(locale).select(Number(value))];
      return format(chosen ?? node.options.other!, locale, values, tag, Number(value));
    }
    if (node.type === "number") return [new Intl.NumberFormat(locale).format(Number(value))];
    if (node.type === "date") return [new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" }).format(new Date(value))];
    return [String(value)];
  });
}
