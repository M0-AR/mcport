import { expect, test } from "@playwright/test";
import { ACME_HUB, signInPage } from "../helpers";

test.describe("search and catalog UI", () => {
  test("anonymous search finds catalog servers", async ({ page }) => {
    await page.goto("/search");
    await expect(page.getByRole("heading", { name: "Search" })).toBeVisible();
    await expect(page.getByText(/MCP Servers?$/).first()).toBeVisible();
    await page
      .getByPlaceholder("Search MCP servers, categories, or endpoints")
      .fill("GitHub");
    await expect(
      page.getByRole("heading", { name: "Remote GitHub", exact: true }),
    ).toBeVisible();
    await expect(page.getByText("Sign in to rate").first()).toBeVisible();
  });

  test("signed-in users can rate a catalog entry", async ({ page }) => {
    await signInPage(page);
    await page.request.put("/api/hubs", { data: { hubId: ACME_HUB } });
    await page.goto("/search");
    await page
      .getByPlaceholder("Search MCP servers, categories, or endpoints")
      .fill("GitHub");
    const rate = page.getByLabel("Rate Remote GitHub");
    await expect(rate).toBeVisible();
    await rate.selectOption("3");
    await expect(
      page.getByText("Saved a 3-star rating for Remote GitHub."),
    ).toBeVisible();
    await expect(rate).toHaveValue("3");
    await rate.selectOption("5");
    await expect(
      page.getByText("Saved a 5-star rating for Remote GitHub."),
    ).toBeVisible();
  });

  test("catalog page filters and shows install actions", async ({ page }) => {
    await signInPage(page);
    await page.request.put("/api/hubs", { data: { hubId: ACME_HUB } });
    await page.goto("/catalog");
    await expect(page.getByRole("heading", { name: "Catalog" })).toBeVisible();
    await page.getByPlaceholder("Search MCP servers").fill("Netlify");
    await expect(
      page.getByRole("heading", { name: "Netlify", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Install/ }).first(),
    ).toBeVisible();
  });
});
