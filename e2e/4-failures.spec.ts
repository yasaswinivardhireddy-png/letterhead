/** What users notice when something breaks. */
import { audit, code, expect, open, publish, ready, releases, risk, service, signIn, signInOnRelease, test } from "./test";

test("a release that does not load is replaced by the stable one, and is rolled back", async ({ page, expected }) => {
  expected.push(/broken on purpose/, /profile@1\.1\.0 failed/, /RUNTIME/, /Federation/i);
  await publish("profile", "1.1.0", "load");
  for (let session = 0; session < 6 && (await releases()).find((r) => r.version === "1.1.0")?.status === "canary"; session++) {
    await signInOnRelease(page.context(), "in-owner", "profile", "1.1.0");
    await page.goto("/en/settings/profile");
    await expect(page.locator("[data-app=profile]")).toHaveAttribute("data-release", "1.0.0");
    await page.getByLabel("City").fill(`Mysuru ${session}`);
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText("Your changes are saved.")).toBeVisible();
    // Everybody else keeps using the stable release meanwhile, which is what the new one is compared with.
    for (let i = 0; i < 12; i++) await stableView(page);
  }
  const broken = (await releases()).find((r) => r.app === "profile" && r.version === "1.1.0");
  expect(broken?.status).toBe("rolled back");
});

async function stableView(page: import("@playwright/test").Page): Promise<void> {
  const context = await page.context().browser()!.newContext();
  await signIn(context, "in-owner");
  await context.request.post("http://localhost:4200/api/events", { headers: { "sec-fetch-site": "same-origin" }, data: [{ kind: "view", app: "profile", version: "1.0.0", failed: false }] });
  await context.close();
}

test("a crash while typing loses nothing", async ({ page, expected }) => {
  expected.push(/broken on purpose/, /failed/, /error occurred/i);
  await publish("profile", "1.2.0", "typing");
  await signInOnRelease(page.context(), "de-owner", "profile", "1.2.0");
  await page.goto("/en/settings/profile");
  await expect(page.locator("[data-app=profile]")).toHaveAttribute("data-release", "1.2.0");
  await page.getByLabel("Email address for customer questions").fill("neu@becker.example");
  await page.getByLabel("Name your customers see").fill("crash");
  await expect(page.locator("[data-app=profile]")).toHaveAttribute("data-release", "1.0.0");
  await expect(page.getByLabel("Email address for customer questions")).toHaveValue("neu@becker.example");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Your changes are saved.")).toBeVisible();
});

test("if no release works, the settings stay readable", async ({ page, expected }) => {
  expected.push(/Failed to load resource/, /failed/i, /RUNTIME/);
  await signIn(page.context(), "in-finance");
  await page.route("**/mf/**/*.js", (route) => route.abort());
  await page.goto("/en/settings/payouts");
  await expect(page.locator("main").getByRole("alert")).toContainText("Editing is not available right now");
  await expect(page.getByText("account ending in")).toBeVisible();
  await expect(page.locator("[data-app=payouts]")).toHaveAttribute("inert", "");
});

test("without the API there is an honest error page, and saving keeps what was typed", async ({ page, expected }) => {
  test.setTimeout(90_000);
  expected.push(/Failed to load resource/);
  await open(page, "/en/settings/profile", "gb-owner");
  await page.getByLabel("City").fill("Bristol");
  await service("graph", "stop");
  try {
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText("What you entered is still here.")).toBeVisible();
    await expect(page.locator("main code")).toHaveText(/^(?!0+$)[0-9a-f]{32}$/);
    const other = await page.context().newPage();
    const answer = await other.goto("/en/settings/profile");
    expect(answer?.status()).toBe(503);
    await expect(other.getByText("Your settings are safe.")).toBeVisible();
    await other.close();
  } finally { await service("graph", "start"); }
  await expect(async () => {
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByText("Your changes are saved.")).toBeVisible({ timeout: 1500 });
  }).toPass({ timeout: 30_000 });
  expect((await audit(page)).filter((entry) => entry === "Changed the business profile").length).toBeGreaterThan(0);
});

test("without the release register, everything continues with the last known releases", async ({ page }) => {
  await open(page, "/en/settings/payouts", "us-finance");
  await service("control", "stop");
  try {
    await page.goto("/en/settings/activity");
    await expect(page.getByRole("heading", { name: "Activity" })).toBeVisible();
    // Files are immutable and already in the browser's cache.
    await page.goto("/en/settings/payouts");
    await ready(page);
    await page.getByLabel("Every Monday").check();
    await page.getByLabel("On the first working day of the month").check();
    await page.getByRole("button", { name: "Save schedule" }).click();
    await expect(page.getByText("Your changes are saved.")).toBeVisible();
  } finally { await service("control", "start"); }
});

for (const [how, behaviour] of [["is down", { down: true }], ["does not answer in time", { delayMs: 5000 }]] as const) {
  test(`if the risk service ${how}, a sensitive change waits for a person`, async ({ page }) => {
    test.setTimeout(90_000);
    await risk(behaviour);
    try {
      await open(page, "/en/settings/payouts", "us-owner");
      await page.getByRole("button", { name: "Change bank account" }).click();
      await page.getByLabel("Routing number").fill("011401533");
      await page.getByLabel("Account number").fill("1111222233");
      await page.getByRole("button", { name: "Save bank account" }).click();
      await page.getByLabel("6-digit code").fill(await code("us-owner"));
      await page.getByRole("button", { name: "Confirm", exact: true }).click();
      await expect(page.getByText("We are checking this account.")).toBeVisible();
    } finally { await risk({}); }
  });
}
