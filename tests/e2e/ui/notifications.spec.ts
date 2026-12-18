import { expect, test } from "@playwright/test";
import { ACME_HUB, signInPage } from "../helpers";

test.describe("notifications UI", () => {
  test("owner sees notifications and can mark all read", async ({ page }) => {
    await signInPage(page);
    await page.request.put("/api/hubs", { data: { hubId: ACME_HUB } });
    await page.goto("/notifications");
    await expect(
      page.getByRole("heading", { name: "Notifications" }),
    ).toBeVisible();
    await expect(page.getByText("Server needs attention")).toBeVisible();
    await expect(page.getByText("Weekly summary ready")).toBeVisible();
    await expect(page.getByText("new", { exact: true }).first()).toBeVisible();

    await page.getByRole("button", { name: "Mark all read" }).click();
    await expect(
      page.getByRole("button", { name: "Mark all read" }),
    ).toHaveCount(0);
    await expect(page.getByText("new", { exact: true })).toHaveCount(0);
  });

  test("notification bell opens the notifications page", async ({ page }) => {
    await signInPage(page);
    await page.request.put("/api/hubs", { data: { hubId: ACME_HUB } });
    await page.goto("/dashboard");
    await page.getByRole("link", { name: /Notifications/ }).first().click();
    await expect(page).toHaveURL(/\/notifications$/);
  });

  test("fresh accounts have an empty inbox", async ({ page }) => {
    await page.goto("/register");
    await page.getByLabel("Name").fill("Empty Inbox");
    await page
      .getByLabel("Email")
      .fill(`empty-inbox-${Date.now().toString(36)}@example.test`);
    await page.getByLabel("Password").fill("Passw0rd!e2e");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await page.goto("/notifications");
    await expect(page.getByText("No notifications yet")).toBeVisible();
  });
});
