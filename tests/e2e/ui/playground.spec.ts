import { expect, test } from "@playwright/test";
import { ACME_HUB, signInPage } from "../helpers";

test.describe("playground UI", () => {
  test.beforeEach(async ({ page }) => {
    await signInPage(page);
    await page.request.put("/api/hubs", { data: { hubId: ACME_HUB } });
  });

  test("starts a chat session and runs a mock tool-backed reply", async ({
    page,
  }) => {
    await page.goto("/playground");
    await expect(
      page.getByRole("heading", { name: "Configuration" }),
    ).toBeVisible();
    await expect(page.getByText("Chat with your MCP tools")).toBeVisible();

    const start = page.getByRole("button", { name: "Start session" }).first();
    await expect(start).toBeEnabled({ timeout: 15_000 });
    await start.click();

    const input = page.getByPlaceholder("Ask the model something...");
    await expect(input).toBeVisible();
    await input.fill("Hello playground");
    await page.getByRole("button", { name: "Send" }).click();
    await expect(page.getByText("Hello playground")).toBeVisible();
    await expect(page.getByText(/Mock reply: tool returned/)).toBeVisible({
      timeout: 30_000,
    });
  });

  test("configuration panel clears, selects, and configures servers and LLM", async ({
    page,
  }) => {
    await page.goto("/playground");
    await expect(
      page.getByRole("heading", { name: "Configuration" }),
    ).toBeVisible();
    await expect(
      page.getByRole("checkbox", { name: /GitHub/ }).first(),
    ).toBeVisible();

    await page.getByRole("button", { name: "Clear" }).click();
    await expect(page.getByText("0 MCP servers connected")).toBeVisible();
    await page.getByRole("button", { name: "Select all" }).click();
    await expect(
      page.getByText(/[1-9]\d* MCP servers connected/),
    ).toBeVisible();

    await page.getByRole("button", { name: "LLM" }).click();
    await expect(page.getByLabel("Max Tokens")).toBeVisible();
    await expect(page.getByText("Anthropic").first()).toBeVisible();
  });

  test("hub without a provider key shows the add-provider empty state", async ({
    page,
  }) => {
    await signInPage(page, "outsider@demo.mcport.dev");
    await page.request.put("/api/hubs", {
      data: { hubId: "demo-hub-outsider" },
    });
    await page.goto("/playground");
    await expect(
      page.getByText("Add a provider key to start chatting"),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Add a provider key" }),
    ).toBeVisible();
  });
});
