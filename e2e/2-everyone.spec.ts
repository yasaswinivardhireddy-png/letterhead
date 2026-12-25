/** Accessibility and languages: every page, in every state, in every language, light and dark. */
import type { Page } from "@playwright/test";
import de from "../apps/payouts/messages/de.json" with { type: "json" };
import en from "../apps/payouts/messages/en.json" with { type: "json" };
import ar from "../apps/payouts/messages/ar.json" with { type: "json" };
import hi from "../apps/payouts/messages/hi.json" with { type: "json" };
import { demoUsers } from "../apps/graph/src/demo.ts";
import { LANGUAGE_NAMES } from "../packages/i18n/src/index.ts";
import { expect, expectAccessible, open, signIn, test } from "./test";

const languages = { en, de, hi, ar } as const;

for (const [locale, messages] of Object.entries(languages)) {
  for (const colorScheme of ["light", "dark"] as const) {
    test(`${locale}, ${colorScheme}: no page or state has an accessibility problem`, async ({ page, expected }) => {
      test.setTimeout(90_000);
      expected.push(/404 \(Not Found\)/); // the last page does not exist
      await page.emulateMedia({ colorScheme });
      await page.goto(`/${locale}/sign-in`);
      await expectAccessible(page);

      await open(page, `/${locale}/settings/profile`, "gb-owner");
      await expect(page.locator("html")).toHaveAttribute("dir", locale === "ar" ? "rtl" : "ltr");
      await expect(page.locator("html")).toHaveAttribute("lang", locale);
      await expectAccessible(page);
      await page.locator("#supportEmail").fill("wrong");
      await page.locator("#line1").fill("");
      await page.locator("#line1").press("Enter");
      await expect(page.locator(".k-summary li")).toHaveCount(2);
      await expectAccessible(page);

      await open(page, `/${locale}/settings/payouts`, "gb-finance");
      await expectAccessible(page);
      await page.getByRole("button", { name: messages["account.change"] }).click();
      await page.getByRole("button", { name: messages["account.save"] }).click();
      await expectAccessible(page);
      await page.locator("#sortCode").fill("20-00-00");
      await page.locator("#accountNumber").fill("55779911");
      await page.getByRole("button", { name: messages["account.save"] }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await expectAccessible(page);

      await page.goto(`/${locale}/settings/activity`);
      await expectAccessible(page);
      await page.goto(`/${locale}/nothing-here`);
      await expect(page.locator("h1")).toBeVisible();
      await expectAccessible(page);
      await open(page, `/${locale}/settings/profile`, "gb-viewer");
      await expectAccessible(page);
    });
  }
}

test("every text on every page can be translated", async ({ page }) => {
  await open(page, "/en-XA/settings/profile", "in-owner");
  await page.locator("#city").fill("");
  await page.locator("#city").press("Enter");
  await expect(page.locator(".k-summary")).toBeVisible();
  expect(await untranslated(page)).toEqual([]);
  await open(page, "/en-XA/settings/payouts", "in-finance");
  await page.locator("main button").first().click();
  expect(await untranslated(page)).toEqual([]);
  await page.goto("/en-XA/settings/activity");
  expect(await untranslated(page)).toEqual([]);
});

/** Texts without the brackets of the pseudo-language did not come from a translation. Data is allowed, hard-coded text is not. */
async function untranslated(page: Page): Promise<string[]> {
  const data = [...demoUsers().map((u) => u.name), ...Object.values(LANGUAGE_NAMES), "Chai Point", "Chai Point Cafés"];
  const texts = await page.evaluate(() => {
    const blocks = [...document.querySelectorAll("p, li, label, legend, h1, h2, h3, button, a, dt, dd, th, td, option")].filter((e) => !e.querySelector("p, li, label, h1, h2, button, a, div"));
    const attributes = [...document.querySelectorAll("[aria-label], [title], [placeholder], [alt]")].flatMap((e) => ["aria-label", "title", "placeholder", "alt"].map((name) => e.getAttribute(name) ?? ""));
    return [...blocks.map((e) => e.textContent?.trim() ?? ""), ...attributes].filter(Boolean);
  });
  expect(texts.length).toBeGreaterThan(8);
  const who = new RegExp(`^(${demoUsers().map((u) => u.name).join("|")}) · \\d+ \\w+ \\d{4}, \\d\\d:\\d\\d UTC$`);
  return texts.filter((text) => !text.includes("⟦") && !data.includes(text) && !who.test(text) && /[A-Za-z]{2}/.test(text));
}

test("the page works at 320 pixels, which is 400% zoom on a laptop", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  // A wide font, and the distances that people may set themselves (WCAG 1.4.12). Fonts differ between systems.
  const roomy = "* { font-family: Verdana, 'DejaVu Sans' !important; letter-spacing: .12em !important; word-spacing: .16em !important; line-height: 1.5 !important }";
  for (const [locale, path] of [["de", "profile"], ["de", "payouts"], ["ar", "payouts"], ["hi", "activity"]]) {
    await open(page, `/${locale}/settings/${path}`, "de-owner");
    for (const css of ["", roomy]) {
      const tooWide = await page.evaluate((text) => {
        const sheet = new CSSStyleSheet();
        sheet.replaceSync(text);
        document.adoptedStyleSheets = [sheet];
        return document.documentElement.scrollWidth - document.documentElement.clientWidth;
      }, css);
      expect(tooWide, `${locale} ${path} scrolls sideways ${css && "with a wide font"}`).toBeLessThanOrEqual(0);
    }
  }
});

test("the browser's language decides where you land, and every language is one click away", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ locale: "hi-IN", ...(baseURL ? { baseURL } : {}) });
  await signIn(context, "in-owner");
  const page = await context.newPage();
  await page.goto("/");
  await expect(page).toHaveURL(/\/hi\/settings\/profile$/);
  await page.getByRole("link", { name: "العربية" }).click();
  await expect(page).toHaveURL(/\/ar\/settings\/profile$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  await context.close();
});
