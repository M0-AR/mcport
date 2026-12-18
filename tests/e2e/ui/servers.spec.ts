import { expect, test } from "@playwright/test";
import { ACME_HUB, FIXTURE_STDIO, signInPage } from "../helpers";

test.describe("MCP servers UI", () => {
  test.beforeEach(async ({ page }) => {
    await signInPage(page);
    await page.request.put("/api/hubs", { data: { hubId: ACME_HUB } });
  });

  test("lists seeded servers with health badges", async ({ page }) => {
    await page.goto("/servers");
    await expect(
      page.getByRole("heading", { name: "MCP Server Management" }),
    ).toBeVisible();
    await expect(page.getByText("GitHub", { exact: true }).first()).toBeVisible();
    await expect(page.getByText("Broken legacy server")).toBeVisible();
    await expect(page.getByText(/spawn legacy-server\.js ENOENT/)).toBeVisible();
    await expect(page.getByText("Staging", { exact: true }).first()).toBeVisible();
  });

  test("add a stdio server through the form, inspect it, then delete it", async ({
    page,
  }) => {
    const name = `uiserver${Date.now().toString(36)}`;
    await page.goto("/servers");
    await page.getByRole("button", { name: "Add server" }).click();
    const form = page.locator("form").filter({ has: page.locator("#server-name") });
    await expect(form).toBeVisible();
    await form.locator("#server-name").fill(name);
    await form.locator("#server-description").fill("Created by the UI spec");
    await form.locator("#server-command").fill(process.execPath);
    await form.locator("#server-args").fill(FIXTURE_STDIO);
    await form.getByRole("button", { name: "Add server" }).click();
    await expect(
      page.getByText("Server added. Discovered 5 tools."),
    ).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(name, { exact: true })).toBeVisible();
    await expect(page.getByText("5 / 5 tools enabled")).toBeVisible();

    await page.getByRole("link", { name }).click();
    await expect(page).toHaveURL(/\/servers\//);
    await page.getByRole("button", { name: "Tools" }).click();
    await expect(page.getByText("sandbox_probe", { exact: true }).first()).toBeVisible();
    await expect(page.getByText("echo", { exact: true }).first()).toBeVisible();

    await page.goto("/servers");
    await page.getByPlaceholder("Search servers").fill(name);
    const card = page
      .getByText(name, { exact: true })
      .locator("xpath=ancestor::div[contains(@class,'p-5')]");
    page.on("dialog", (dialog) => dialog.accept());
    await card.getByRole("button", { name: "Delete" }).click();
    await expect(page.getByText(`Removed ${name}.`)).toBeVisible();
    await expect(page.getByText(name, { exact: true })).toHaveCount(0);
  });

  test("server search filters the list", async ({ page }) => {
    await page.goto("/servers");
    await page.getByPlaceholder("Search servers").fill("postgres");
    await expect(page.getByText("Postgres", { exact: true }).first()).toBeVisible();
    await expect(page.getByText("Linear", { exact: true })).toHaveCount(0);
    await page.getByPlaceholder("Search servers").fill("no-such-server-xyz");
    await expect(page.getByText(/No servers match/)).toBeVisible();
  });

  test("member without access only sees shared servers", async ({ page }) => {
    await signInPage(page, "member@demo.mcport.dev");
    await page.request.put("/api/hubs", { data: { hubId: ACME_HUB } });
    await page.goto("/servers");
    await expect(page.getByText("Slack", { exact: true }).first()).toBeVisible();
    await expect(page.getByText("Filesystem", { exact: true }).first()).toBeVisible();
    await expect(page.getByText("Linear", { exact: true })).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Add server" }),
    ).toHaveCount(0);
  });
});
