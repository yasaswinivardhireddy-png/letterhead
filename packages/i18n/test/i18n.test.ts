import { describe, expect, it } from "vitest";
import { createI18n } from "../src/index.ts";
import { parse } from "../src/format.ts";

const items = "{n, plural, =0 {Nothing} one {# item} other {# items}} for <b>{name}</b>";

it("formats numbers, plurals and tags", () => {
  const { t, rich } = createI18n("en", { items });
  expect(t("items", { n: 0, name: "Asha" })).toBe("Nothing for Asha");
  expect(t("items", { n: 1, name: "Asha" })).toBe("1 item for Asha");
  expect(t("items", { n: 1200, name: "<i>" })).toBe("1,200 items for <i>");
  expect(rich("items", { n: 2, name: "Asha" }, (tag, children) => ({ tag, children }))).toEqual(["2", " items", " for ", { tag: "b", children: ["Asha"] }]);
});

it("uses the plural forms and number formats of each language", () => {
  const ar = createI18n("ar", { n: "{n, plural, zero {0} one {1} two {2} few {few} many {many} other {other}}" });
  expect([0, 1, 2, 3, 11, 100].map((n) => ar.t("n", { n }))).toEqual(["0", "1", "2", "few", "many", "other"]);
  expect(createI18n("hi", { n: "{n, number}" }).t("n", { n: 1234567 })).toBe("12,34,567");
  expect(createI18n("de", { d: "{d, date}" }).t("d", { d: new Date("2027-01-05T00:00:00Z") })).toBe("5. Januar 2027");
});

it("marks everything that went through translation in the pseudo-language, and leaves values alone", () => {
  expect(createI18n("en-XA", { items }).t("items", { n: 3, name: "Anna" })).toBe("⟦3 îtéms för Anna⟧");
});

describe("mistakes are errors, not blank spaces", () => {
  it.each(["{", "a}", "{n, plural, one {x}}", "{n, money}", "<b>x", "{n, plural, one {x} other {y}"])("%s", (message) => {
    expect(() => parse(message)).toThrow(SyntaxError);
  });
  it("missing messages and values", () => {
    const { t } = createI18n("en", { hi: "Hello {name}" });
    expect(() => t("hi")).toThrow("missing value for {name}");
    expect(() => t("nope" as "hi")).toThrow("no message 'nope'");
  });
});
