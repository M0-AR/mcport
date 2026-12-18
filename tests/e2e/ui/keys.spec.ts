import { expect, test } from "@playwright/test";
import { ACME_HUB, signInPage, unique } from "../helpers";

test.describe("API keys UI", () => {
  test.beforeEach(async ({ page }) => {
    await signInPage(page);
    await page.request.put("/api/hubs", { data: { hubId: ACME_HUB } });
  });

  test("lists seeded keys and the gateway endpoint", async ({ page }) => {
    await page.goto("/keys");
    await expect(page.getByRole("heading", { name: "API Keys" })).toBeVisible();
    await expect(page.getByText("Production gateway")).toBeVisible();
    await expect(page.getByText("Priya laptop")).toBeVisible();
    await expect(page.getByText("/api/mcp", { exact: false }).first()).toBeVisible();
  });

  test("create a key, see the one-time secret, then revoke it", async ({
    page,
  }) => {
    const label = unique("ui-key");
    await page.goto("/keys");
    await page.getByRole("button", { name: "Create Key" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await dialog.getByLabel("API Key Name").fill(label);
    await dialog.getByRole("button", { name: "Create Key" }).click();
    await expect(
      page.getByRole("heading", { name: "API Key Created Successfully" }),
    ).toBeVisible();
    await expect(page.getByText(/mcport_/).first()).toBeVisible();
    await page.getByRole("button", { name: "Done" }).click();
    await expect(page.getByText(label, { exact: true })).toBeVisible();

    const row = page
      .getByText(label, { exact: true })
      .locator("xpath=../../..");
    page.on("dialog", (dialog) => dialog.accept());
    await row.getByRole("button", { name: "Revoke" }).click();
    await expect(page.getByText(`Revoked "${label}".`)).toBeVisible();
    await expect(row.getByText("revoked", { exact: true })).toBeVisible();
  });

  test("rename an existing key", async ({ page }) => {
    const label = unique("ui-rename");
    const renamed = `${label}-v2`;
    await page.goto("/keys");
    await page.getByRole("button", { name: "Create Key" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("API Key Name").fill(label);
    await dialog.getByRole("button", { name: "Create Key" }).click();
    await expect(
      page.getByRole("heading", { name: "API Key Created Successfully" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Done" }).click();

    const row = page
      .getByText(label, { exact: true })
      .locator("xpath=../../..");
    await row.getByRole("button", { name: "Edit" }).click();
    const editDialog = page.getByRole("dialog");
    await editDialog.getByLabel("API Key Name").fill(renamed);
    await editDialog.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText(`Renamed key to "${renamed}".`)).toBeVisible();
    await expect(page.getByText(renamed, { exact: true })).toBeVisible();
  });

  test("member sees their own keys and the create control", async ({ page }) => {
    await signInPage(page, "member@demo.mcport.dev");
    await page.request.put("/api/hubs", { data: { hubId: ACME_HUB } });
    await page.goto("/keys");
    await expect(page.getByRole("heading", { name: "API Keys" })).toBeVisible();
    await expect(page.getByText("Priya laptop")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Create Key" }).first(),
    ).toBeVisible();
  });
});
