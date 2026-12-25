import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { type BrowserContext, type Page, test as base, expect } from "@playwright/test";
import { demoCode } from "../apps/graph/src/demo.ts";

export { expect };
const SHELL = "http://localhost:4200";
const [CONTROL, RISK, SERVICES] = [4202, 4203, 4209].map((port) => `http://127.0.0.1:${port}`);

/** Every test fails if the browser reports an error that the test did not announce, for example a hydration mismatch. */
export const test = base.extend<{ expected: RegExp[] }>({
  expected: [async ({ page }, use) => {
    const expected: RegExp[] = [];
    const seen: string[] = [];
    page.on("pageerror", (error) => seen.push(error.message));
    page.on("console", (message) => { if (["error", "warning"].includes(message.type())) seen.push(message.text()); });
    await use(expected);
    expect(seen.filter((text) => !expected.some((pattern) => pattern.test(text)))).toEqual([]);
  }, { auto: true }],
});

export async function signIn(context: BrowserContext, user: string): Promise<void> {
  const answer = await context.request.post(`${SHELL}/api/session`, { form: { locale: "en", user: `${user}|mer_${user.slice(0, 2)}` }, headers: { "sec-fetch-site": "same-origin" }, maxRedirects: 0 });
  expect(answer.status()).toBe(303);
}

export async function open(page: Page, path: string, user?: string): Promise<void> {
  if (user) await signIn(page.context(), user);
  await page.goto(path);
  if (/settings\/(profile|payouts)/.test(path)) await ready(page);
}
export const ready = (page: Page): Promise<void> => expect(page.locator("main [data-release]")).toBeAttached();

/** Waits for the next 30 seconds if the current code was already used: the server accepts each code once. */
const used = new Map<string, string>();
export async function code(user: string): Promise<string> {
  while (used.get(user) === demoCode(user)) await new Promise((resolve) => setTimeout(resolve, 500));
  used.set(user, demoCode(user));
  return demoCode(user);
}

export async function audit(page: Page): Promise<string[]> {
  await page.goto("/en/settings/activity");
  return page.locator(".activity li strong").allTextContents();
}

const violationsOf = async (page: Page) => (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]).analyze()).violations;
export async function expectAccessible(page: Page): Promise<void> {
  expect((await violationsOf(page)).map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
}

// --- releases and failures ------------------------------------------------------------------------------------

export async function publish(app: string, version: string, breaks = ""): Promise<void> {
  if (!existsSync(`artifacts/${app}/${version}/release.json`)) execFileSync(process.execPath, ["scripts/build-remote.ts", app, version], { env: { ...process.env, LETTERHEAD_BREAK: breaks } });
  const answer = await fetch(`${CONTROL}/v1/releases`, { method: "POST", headers: { authorization: "Bearer token-for-end-to-end-tests" }, body: JSON.stringify({ app, version }) });
  expect(answer.status).toBe(201);
  await new Promise((resolve) => setTimeout(resolve, 1200)); // the shell asks for new releases once a second
}
export const releases = async (): Promise<{ app: string; version: string; status: string; reason: string | null }[]> => (await fetch(`${CONTROL}/v1/releases`)).json();

/** A new release only reaches few sessions, so this signs in until it finds one that gets it. */
export async function signInOnRelease(context: BrowserContext, user: string, app: string, version: string): Promise<void> {
  for (let attempt = 0; attempt < 400; attempt++) {
    await signIn(context, user);
    if ((await (await context.request.get(`${SHELL}/en/settings/${app}`)).text()).includes(`/mf/${app}/${version}/`)) return;
  }
  throw new Error(`no session got ${app}@${version}`);
}
export const risk = async (behaviour: { down?: boolean; delayMs?: number; review?: boolean }): Promise<void> => { await fetch(`${RISK}/behaviour`, { method: "PUT", body: JSON.stringify(behaviour) }); };
export const service = async (name: "graph" | "control", action: "stop" | "start"): Promise<void> => { expect((await fetch(`${SERVICES}/${name}/${action}`, { method: "PUT" })).ok).toBe(true); };
