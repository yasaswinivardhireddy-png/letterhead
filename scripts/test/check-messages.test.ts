import { expect, it } from "vitest";
import { check } from "../check-messages.ts";

const good = { items: "{n, plural, one {# item} other {# items}} until {date, date}" };
const others = { de: { items: "{n, plural, one {# Ding} other {# Dinge}} bis {date, date}" }, hi: { items: "{n, plural, one {# चीज़} other {# चीज़ें}} {date, date} तक" },
  ar: { items: "{n, plural, zero {a} one {b} two {c} few {d} many {e} other {f}} {date, date}" } };

it("accepts complete translations", () => expect(check({ en: good, ...others })).toEqual([]));

it.each([
  ["a missing message", {}, "is missing"],
  ["a lost placeholder", { items: "{n, plural, one {# Ding} other {# Dinge}}" }, "uses {n: plural}"],
  ["a date printed as raw data", { items: "{n, plural, one {#} other {#}} bis {date}" }, "raw data"],
  ["a message that was never translated", good, "still in English"],
  ["broken syntax", { items: "{n, plural, one {#" }, "Error"],
  ["an extra message", { items: others.de.items, extra: "x" }, "does not exist in English"],
])("reports %s", (_, de, problem) => expect(check({ en: good, ...others, de: de as Record<string, string> }).join()).toContain(problem));

it("knows that Arabic needs six plural forms", () => {
  expect(check({ en: good, ...others, ar: { items: "{n, plural, one {a} other {b}} {date, date}" } }).map((p) => p.split("'")[1]).sort()).toEqual(["few", "many", "two", "zero"]);
});
