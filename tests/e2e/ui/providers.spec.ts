import { expect, test } from "@playwright/test";
import { ACME_HUB, signInPage } from "../helpers";

test.describe("provider keys UI", () => {
  test("owner saves and deletes an OpenAI key", async ({ page }) => {
    await signInPage(page);
    await page.request.put("/api/hubs", { data: { hubId: ACME_HUB } });
    await page.goto("/providers");
    await expect(
      page.getByRole("heading", { name: "AI Provider Keys" }),
    ).toBeVisible();
    await expect(page.getByText("0001")).toBeVisible();

    const openaiForm = page
      .locator("form")
      .filter({ has: page.locator("#provider-openai") });
    await openaiForm.locator("#provider-openai").fill("sk-openai-e2e-4242");
    await openaiForm.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("OpenAI API key saved.")).toBeVisible();
    await expect(page.getByText("4242")).toBeVisible();

    page.on("dialog", (dialog) => dialog.accept());
    await openaiForm.getByRole("button", { name: "Delete" }).click();
    await expect(page.getByText("OpenAI API key deleted.")).toBeVisible();
    await expect(page.getByText("4242")).toHaveCount(0);
  });

  test("member sees keys read-only", async ({ page }) => {
    await signInPage(page, "member@demo.mcport.dev");
    await page.request.put("/api/hubs", { data: { hubId: ACME_HUB } });
    await page.goto("/providers");
    await expect(
      page.getByRole("heading", { name: "AI Provider Keys" }),
    ).toBeVisible();
    await expect(
      page.getByText("Only hub owners and admins can manage provider API keys."),
    ).toBeVisible();
    await expect(page.locator("#provider-anthropic")).toHaveCount(0);
  });
});
