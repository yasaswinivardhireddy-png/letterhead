/**
 * Page speed as users with a mid-range phone on slow 4G get it (Lighthouse's mobile profile: 150 ms round trips,
 * 1.6 Mbit/s, processor four times slower). Fails if a page misses a budget from bench/budgets.json.
 *
 * Usage: node bench/web.ts [runs] [--json file] [--compare]    --compare also measures without server rendering
 */
import { readFileSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";
import { launch } from "chrome-launcher";
import lighthouse from "lighthouse";
import { BASE, busy, machine, output, percentile, signIn, withStack } from "./stack.ts";

const runs = Number(process.argv[2]) || 5;
const budgets = JSON.parse(readFileSync("bench/budgets.json", "utf8")) as Record<string, { min?: number; max?: number }>;
const PAGES = [["en/settings/profile", "in-owner"], ["en/settings/payouts", "in-owner"], ["ar/settings/profile", "ae-owner"]] as const;
const median = (values: number[]): number => percentile(values, 0.5);

/** A new browser every time: Lighthouse can fail to empty the cache, and then measures a second visit without saying so. */
async function visit(url: string, cookie: string): Promise<NonNullable<Awaited<ReturnType<typeof lighthouse>>>["lhr"]> {
  for (let attempt = 0; attempt < 8; attempt++) {
    const browser = await launch({ chromeFlags: ["--headless=new", "--no-sandbox"] });
    try {
      const lhr = (await lighthouse(url, { port: browser.port, logLevel: "error", output: "json", extraHeaders: { cookie }, onlyCategories: ["performance", "accessibility", "best-practices"] }))?.lhr;
      // On a busy machine a trace can come out incomplete. Then the run says nothing and is repeated.
      if (lhr && Object.values(lhr.categories).every((category) => category.score !== null)) return lhr;
    } finally { browser.kill(); }
  }
  throw new Error("Lighthouse did not get a complete result");
}

async function audit(path: string, user: string): Promise<Record<string, number>> {
  const cookie = await signIn(user);
  const results: Record<string, number>[] = [];
  for (let i = 0; i < runs; i++) {
    const { categories, audits } = await visit(`${BASE}/${path}`, cookie);
    const { items: files } = audits["network-requests"]!.details as unknown as { items: { resourceType: string; transferSize: number }[] };
    results.push({
      performance: Math.round(categories.performance!.score! * 100), accessibility: Math.round(categories.accessibility!.score! * 100), bestPractices: Math.round(categories["best-practices"]!.score! * 100),
      firstPaint_ms: Math.round(audits["first-contentful-paint"]!.numericValue!), largestPaint_ms: Math.round(audits["largest-contentful-paint"]!.numericValue!),
      blocked_ms: Math.round(audits["total-blocking-time"]!.numericValue!), layoutShift: Number(audits["cumulative-layout-shift"]!.numericValue!.toFixed(3)),
      script_kB: Math.round(files.filter((f) => f.resourceType === "Script").reduce((sum, f) => sum + f.transferSize, 0) / 1000), total_kB: Math.round(files.reduce((sum, f) => sum + f.transferSize, 0) / 1000),
    });
  }
  return Object.fromEntries(Object.keys(results[0]!).map((key) => [key, median(results.map((r) => r[key]!))]));
}

/** Slows down a real browser and uses the page: when can the form be read, and how long does the slowest interaction take? */
async function experience(): Promise<{ formVisible_ms: number; slowestInteraction_ms: number }> {
  const browser = await chromium.launch(process.env.CI ? {} : { channel: "msedge" });
  const visible: number[] = [];
  const slowest: number[] = [];
  for (let i = 0; i < runs; i++) {
    const context = await browser.newContext({ viewport: { width: 412, height: 823 } });
    const [name, value] = (await signIn("in-owner")).split(/=(.*)/s) as [string, string];
    await context.addCookies([{ name, value, url: BASE.replace("http:", "https:"), secure: true, httpOnly: true, sameSite: "Lax" }]);
    const page = await context.newPage();
    const devtools = await context.newCDPSession(page);
    await devtools.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    await devtools.send("Network.enable");
    await devtools.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: (1.6e6 / 8) * 0.9, uploadThroughput: (750e3 / 8) * 0.9 });
    await page.addInitScript(() => {
      const w = window as unknown as { slowest: number };
      w.slowest = 0;
      new PerformanceObserver((list) => { for (const e of list.getEntries()) if ((e as PerformanceEventTiming).interactionId) w.slowest = Math.max(w.slowest, e.duration); }).observe({ type: "event", durationThreshold: 16, buffered: true } as PerformanceObserverInit);
    });
    const start = performance.now();
    await page.goto(`${BASE}/en/settings/profile`, { waitUntil: "commit" });
    await page.getByLabel("Legal name of the business").waitFor();
    visible.push(performance.now() - start);
    await page.locator("main [data-release]").waitFor({ state: "attached" });
    await page.getByLabel("City").click();
    await page.keyboard.type("Bengaluru North", { delay: 60 });
    await page.getByRole("button", { name: "Change tax number" }).click();
    await page.getByRole("button", { name: "Save changes" }).click();
    await page.locator(".k-summary").waitFor();
    await page.waitForTimeout(300);
    slowest.push(await page.evaluate(() => (window as unknown as { slowest: number }).slowest));
    await context.close();
  }
  await browser.close();
  return { formVisible_ms: Math.round(median(visible)), slowestInteraction_ms: median(slowest) };
}

const result = await withStack(async () => {
  await fetch(`${BASE}/en/settings/profile`, { headers: { cookie: await signIn("in-owner") } });
  const otherLoadPercent = await busy();
  const pages: Record<string, Record<string, number>> = {};
  for (const [path, user] of PAGES) pages[path] = await audit(path, user);
  return { machine: machine(), otherLoadPercent, runs, pages, experience: await experience() };
});
const comparison = process.argv.includes("--compare") ? { withoutServerRendering: await withStack(experience, { REMOTE_SSR: "off" }) } : {};
console.table(result.pages);
console.log(result.experience, comparison);
const file = output("--json");
if (file) writeFileSync(file, `${JSON.stringify({ ...result, ...comparison }, null, 2)}\n`);

const missed = Object.entries({ ...result.pages, experience: result.experience }).flatMap(([page, values]) => Object.entries(budgets).flatMap(([name, { min = -Infinity, max = Infinity }]) => {
  const value = (values as Record<string, number>)[name];
  return value === undefined || (value >= min && value <= max) ? [] : [`${page}: ${name} is ${value}, the budget is ${Number.isFinite(min) ? `at least ${min}` : `at most ${max}`}`];
}));
console.log(missed.length ? `Missed budgets:\n${missed.join("\n")}` : "All budgets are met.");
process.exit(missed.length ? 1 : 0);
