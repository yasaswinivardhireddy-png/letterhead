import { expect, open, signIn, test } from "./test";

test("pages only run scripts that belong to them", async ({ page, expected }) => {
  const answer = await page.request.get("/en/sign-in");
  const policy = answer.headers()["content-security-policy"] ?? "";
  expect(policy).toContain("default-src 'none'");
  expect(policy).not.toMatch(/unsafe-inline|unsafe-eval|https?:/);
  expect((await page.request.get("/en/sign-in")).headers()["content-security-policy"]).not.toBe(policy);

  expected.push(/Content Security Policy/, /violates/);
  await open(page, "/en/settings/profile", "in-owner");
  const ran = await page.evaluate(async () => {
    document.body.insertAdjacentHTML("beforeend", `<img src="data:," onerror="window.hacked = 1"><a href="javascript:window.hacked = 2" id="bad">x</a>`);
    document.querySelector<HTMLAnchorElement>("#bad")!.click();
    // Code that a test evaluates directly may use eval. What runs later follows the rules of the page.
    await new Promise((resolve) => setTimeout(resolve, 200));
    try { new Function("window.hacked = 3")(); } catch { /* refused */ }
    return (window as { hacked?: number }).hacked;
  });
  expect(ran).toBeUndefined();
});

test("what people type is shown as text, never run", async ({ page }) => {
  const nasty = `<img src=x onerror=alert(1)>"'&{name}`;
  await open(page, "/en/settings/profile", "us-owner");
  await page.getByLabel("Name your customers see").fill(nasty);
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Your changes are saved.")).toBeVisible();
  await page.reload();
  await expect(page.locator(".brand")).toHaveText(nasty);
  await expect(page.getByLabel("Name your customers see")).toHaveValue(nasty);
  expect(await page.locator("img").count()).toBe(0);
});

test("the session cannot be read, forged or used by other websites", async ({ page, request }) => {
  await signIn(page.context(), "in-owner");
  const [cookie] = await page.context().cookies();
  expect(cookie).toMatchObject({ name: "__Host-letterhead", httpOnly: true, secure: true, sameSite: "Lax" });
  expect(Buffer.from(cookie!.value.split(".").at(-2)!, "base64url").toString("latin1")).not.toContain("in-owner");

  const operation = { data: { id: "0".repeat(64) } };
  expect((await page.request.post("/api/graph", { ...operation, headers: { "sec-fetch-site": "cross-site" } })).status()).toBe(403);
  expect((await page.request.post("/api/graph", { ...operation, headers: { origin: "https://evil.example" } })).status()).toBe(403);
  expect((await request.post("/api/graph", { ...operation, headers: { "sec-fetch-site": "same-origin" } })).status()).toBe(401);
  const forged = `${cookie!.value.slice(0, -4)}AAAA`;
  expect((await request.post("/api/graph", { ...operation, headers: { "sec-fetch-site": "same-origin", cookie: `__Host-letterhead=${forged}` } })).status()).toBe(401);
});

test("server code of micro-frontends is not served to browsers", async ({ request }) => {
  expect((await request.get("/mf/profile/1.0.0/remoteEntry.js")).status()).toBe(200);
  for (const file of ["server.cjs", "release.json", "..%2f1.0.0%2fserver.cjs", "missing.js"]) expect((await request.get(`/mf/profile/1.0.0/${file}`)).status(), file).toBe(404);
});

test("a file that was changed after publishing does not run", async ({ page, expected }) => {
  expected.push(/integrity/i, /failed/i, /Failed to load/);
  await signIn(page.context(), "in-owner");
  await page.route("**/remoteEntry.js", async (route) => { const answer = await route.fetch(); await route.fulfill({ response: answer, body: `${await answer.text()}\nwindow.hacked = true;` }); });
  await page.goto("/en/settings/profile");
  await expect(page.getByText("Editing is not available right now")).toBeVisible();
  expect(await page.evaluate(() => (window as { hacked?: boolean }).hacked)).toBeUndefined();
});
