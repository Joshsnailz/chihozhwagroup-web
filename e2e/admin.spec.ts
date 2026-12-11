import { expect, test } from "@playwright/test";

async function signIn(page: import("@playwright/test").Page) {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/login/);
  await page.getByLabel("Email").fill("admin@chihozhwa.test");
  await page.getByLabel("Password", { exact: true }).fill("demo-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
}

test.describe("admin", () => {
  test("refuses a wrong password", async ({ page }) => {
    await page.goto("/admin/login");
    await page.getByLabel("Email").fill("admin@chihozhwa.test");
    await page.getByLabel("Password", { exact: true }).fill("wrong");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "don't match" })).toBeVisible();
  });

  test("signs in, audits a conversation and signs out", async ({ page }) => {
    await signIn(page);
    await expect(page.getByText("Conversations").first()).toBeVisible();

    await page.getByRole("link", { name: "Conversations" }).first().click();
    await expect(page.getByRole("heading", { name: "Conversations", level: 1 })).toBeVisible();
    const rows = page.locator("tbody tr");
    await expect(rows.first()).toBeVisible();
    await rows.first().getByRole("link").first().click();

    await expect(page.getByRole("heading", { name: "Audit, turn by turn" })).toBeVisible();
    const turn = page.getByTestId("turn-card").first();
    await expect(turn).toBeVisible();
    await expect(page.getByTestId("transcript")).toBeVisible();

    // Open the first step and see its request and response.
    await turn.locator("ol button").first().click();
    await expect(turn.getByText("Request", { exact: true })).toBeVisible();
    await expect(turn.getByText("Response", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Account menu" }).click();
    await page.getByRole("menuitem", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/admin\/login/);
  });

  test("filters conversations by flag", async ({ page }) => {
    await signIn(page);
    await page.goto("/admin/conversations?flag=claimed_before_tool");
    const rows = page.locator("tbody tr").filter({ has: page.getByRole("link") });
    await expect(rows.first()).toBeVisible();
    for (const row of await rows.all()) {
      await expect(row).toContainText("claimed_before_tool");
    }
  });

  test("opens a customer's details", async ({ page }) => {
    await signIn(page);
    await page.goto("/admin/customers");
    await page.locator("tbody tr").first().getByRole("button", { name: /Details/ }).click();
    const drawer = page.getByRole("dialog");
    await expect(drawer).toContainText("Identity details");
    await expect(drawer).toContainText("Recent bills");
  });
});
