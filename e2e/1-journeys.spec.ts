import { audit, code, expect, open, ready, signIn, test } from "./test";

test("change the profile, and find it in the activity", async ({ page }) => {
  await open(page, "/en/settings/profile", "in-owner");
  await page.getByLabel("Name your customers see").fill("Chai Point Cafés");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("status").getByText("Your changes are saved.")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Name your customers see")).toHaveValue("Chai Point Cafés");
  await expect(page.locator(".brand")).toHaveText("Chai Point Cafés");
  expect(await audit(page)).toEqual(["Changed the business profile"]);
});

test("everything works with the keyboard alone", async ({ page }) => {
  await open(page, "/en/settings/profile", "gb-owner");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to the settings" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("main")).toBeFocused();
  const postcode = page.getByLabel("Postal code");
  for (let i = 0; i < 12 && !(await postcode.evaluate((e) => e === document.activeElement)); i++) await page.keyboard.press("Tab");
  await page.keyboard.press("Control+A");
  await page.keyboard.type("not a postcode");
  await page.keyboard.press("Enter");
  // The focus moves to the summary, whose link leads to the field.
  await expect(page.getByRole("group", { name: "Fix 1 problem to continue" })).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(postcode).toBeFocused();
  await expect(postcode).toHaveAccessibleDescription(/does not look right/);
  await page.keyboard.press("Control+A");
  await page.keyboard.type("sw1a 1aa");
  await expect(postcode).not.toHaveAttribute("aria-invalid", "true");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Your changes are saved.")).toBeVisible();
  await expect(postcode).toHaveValue("SW1A1AA");
});

test("a new bank account needs an authenticator code, and pauses payouts", async ({ page }) => {
  await open(page, "/en/settings/payouts", "in-finance");
  await page.getByRole("button", { name: "Change bank account" }).click();
  await page.getByLabel("Bank branch code (IFSC)").fill("sbin 0001234");
  await page.getByLabel("Account number").fill("9988 7766 5544");
  await page.getByRole("button", { name: "Save bank account" }).click();
  const dialog = page.getByRole("dialog", { name: "Confirm that it is you" });
  const right = await code("in-finance");
  await dialog.getByLabel("6-digit code").fill(right === "123456" ? "654321" : "123456");
  await page.keyboard.press("Enter");
  await expect(dialog.getByText("This code is not valid.")).toBeVisible();
  await expect(dialog.getByLabel("6-digit code")).toBeFocused();
  await dialog.getByLabel("6-digit code").fill(right);
  await page.keyboard.press("Enter");
  await expect(page.getByText("account ending in 5544")).toBeVisible();
  await expect(page.getByText(/Payouts are paused until \d+ \w+ 20\d\d because/)).toBeVisible();
  expect(await page.content()).not.toContain("998877665544");
});

test("a new legal name waits for a check", async ({ page }) => {
  await open(page, "/en/settings/profile", "ae-owner");
  await page.getByLabel("Legal name of the business").fill("Marina Fragrances LLC");
  await page.getByRole("button", { name: "Save changes" }).click();
  await page.getByLabel("6-digit code").fill(await code("ae-owner"));
  await page.getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(page.getByText("We check it before it takes effect")).toBeVisible();
  await expect(page.getByText("We are checking your new legal name: Marina Fragrances LLC")).toBeVisible();
  await expect(page.getByLabel("Legal name of the business")).toHaveValue("Marina Perfumes LLC");
});

test("two people edit at the same time, and nobody loses work", async ({ page, browser }) => {
  await open(page, "/en/settings/profile", "us-owner");
  const colleague = await browser.newPage();
  await signIn(colleague.context(), "us-owner");
  await colleague.goto("/en/settings/profile");
  await ready(colleague);
  await colleague.getByLabel("City").fill("Oakland");
  await colleague.getByRole("button", { name: "Save changes" }).click();
  await expect(colleague.getByText("Your changes are saved.")).toBeVisible();

  await page.getByLabel("Name your customers see").fill("Lopez Studio");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Somebody else changed these settings")).toBeVisible();
  await page.getByRole("button", { name: "Show the new version" }).click();
  await expect(page.getByLabel("City")).toHaveValue("Oakland");
  await page.getByLabel("Name your customers see").fill("Lopez Studio");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Your changes are saved.")).toBeVisible();
  await colleague.close();
});

test("an answer that gets lost on the way back does not apply the change twice", async ({ page, expected }) => {
  expected.push(/Failed to load resource/);
  await open(page, "/en/settings/payouts", "de-finance");
  let lost = 0;
  await page.route("**/api/graph", async (route) => {
    if (lost++) return route.continue();
    await route.fetch(); // the server receives and applies it …
    await route.abort(); // … but the browser never learns about it
  });
  await page.getByLabel("Every working day").check();
  await page.getByRole("button", { name: "Save schedule" }).dblclick();
  await expect(page.getByText("What you entered is still here.")).toBeVisible();
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("Your changes are saved.")).toBeVisible();
  expect(await audit(page)).toEqual(["Changed the payout schedule"]);
});

test("people see only what their role allows", async ({ page }) => {
  await open(page, "/en/settings/payouts", "in-viewer");
  await expect(page.getByText("only the owner and the finance team can change them")).toBeVisible();
  await expect(page.locator("main button, main input")).toHaveCount(0);
  await page.goto("/en/settings/profile");
  await expect(page.locator("main button, main input")).toHaveCount(0);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/sign-in/);
  await page.goto("/en/settings/profile");
  await expect(page).toHaveURL(/sign-in/);
});
