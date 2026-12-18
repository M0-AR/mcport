import { expect, test } from "@playwright/test";
import {
  ACME_HUB,
  DEMO_PASSWORD,
  OWNER,
  signInPage,
  unique,
} from "../helpers";

test.describe("authentication UI", () => {
  test("register a new account and land on the dashboard", async ({ page }) => {
    const email = `${unique("ui-signup")}@example.test`;
    await page.goto("/register");
    await expect(
      page.getByRole("heading", { name: "Create your account" }),
    ).toBeVisible();
    await page.getByLabel("Name").fill("UI Signup");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill("Passw0rd!e2e");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
    await expect(
      page.getByRole("complementary").getByText(email),
    ).toBeVisible();
  });

  test("sign in with demo credentials, then sign out", async ({ page }) => {
    await page.goto("/login");
    await expect(
      page.getByRole("heading", { name: "Welcome back" }),
    ).toBeVisible();
    await page.getByLabel("Email").fill(OWNER);
    await page.getByLabel("Password").fill(DEMO_PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(
      page.getByRole("complementary").getByText(OWNER),
    ).toBeVisible();

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login$/);
    await expect(
      page.getByRole("heading", { name: "Welcome back" }),
    ).toBeVisible();
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login$/);
  });

  test("wrong password shows an error and keeps the user on the page", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(OWNER);
    await page.getByLabel("Password").fill("wrong-password-123");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByText(/invalid|incorrect|wrong/i)).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
  });

  test("anonymous visitors are redirected from app pages", async ({ page }) => {
    for (const path of ["/dashboard", "/keys", "/servers", "/teams"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/login$/);
    }
  });

  test("demo owner sees the Acme hub in the sidebar", async ({ page }) => {
    await signInPage(page);
    await page.request.put("/api/hubs", { data: { hubId: ACME_HUB } });
    await page.goto("/dashboard");
    await expect(
      page.getByRole("complementary").getByText("Acme Labs"),
    ).toBeVisible();
  });
});
