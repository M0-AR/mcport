import { expect, test } from "@playwright/test";
import { ACME_HUB, FIXTURE_STDIO, signInPage } from "../helpers";

test.describe("sharing UI", () => {
  test.beforeEach(async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await signInPage(page);
    await page.request.put("/api/hubs", { data: { hubId: ACME_HUB } });
  });

  test("share a server from the list and open the public page", async ({
    page,
  }) => {
    const name = `uishopenshare${Date.now().toString(36)}`;
    const created = await page.request.post("/api/servers", {
      data: {
        name,
        transport: "stdio",
        command: process.execPath,
        args: [FIXTURE_STDIO],
      },
    });
    expect(created.status()).toBe(201);

    await page.goto("/servers");
    await page.getByPlaceholder("Search servers").fill(name);
    const card = page
      .getByText(name, { exact: true })
      .locator("xpath=ancestor::div[contains(@class,'p-5')]");
    await card.getByRole("button", { name: "Share" }).click();
    const notice = page.getByText(/Read-only share link copied:/);
    await expect(notice).toBeVisible();
    const text = (await notice.textContent()) ?? "";
    const url = text.match(/https?:\/\/\S+/)?.[0];
    expect(url).toBeTruthy();

    await page.goto(url!);
    await expect(
      page.getByRole("heading", { name: `${name} (server)` }),
    ).toBeVisible();
    await expect(page.getByText("Read-only view.")).toBeVisible();
    await expect(page.getByText(name, { exact: true })).toBeVisible();
    await expect(page.getByText("5 tools")).toBeVisible();
    await expect(page.getByText("sandbox_probe", { exact: true })).toBeVisible();
  });

  test("sharing page lists seeded links and can revoke one", async ({ page }) => {
    await page.goto("/sharing");
    await expect(page.getByRole("heading", { name: "Sharing" })).toBeVisible();
    await expect(page.getByText("Acme Labs (hub)").first()).toBeVisible();
    await expect(page.getByText("GitHub (server)").first()).toBeVisible();
    await expect(page.getByText("Linear (server)").first()).toBeVisible();
    await expect(page.getByText("revoked").first()).toBeVisible();

    const name = `uishopenshare2${Date.now().toString(36)}`;
    const created = await page.request.post("/api/servers", {
      data: {
        name,
        transport: "stdio",
        command: process.execPath,
        args: [FIXTURE_STDIO],
      },
    });
    expect(created.status()).toBe(201);
    await page.request.post("/api/shares", { data: {} });
    await page.goto("/sharing");
    page.on("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "Revoke" }).first().click();
    await expect(page.getByText("Share link revoked.")).toBeVisible();
  });

  test("revoked and unknown share links are unavailable", async ({ page }) => {
    await page.goto("/s/demoShareLinearRevokedToken2026");
    await expect(
      page.getByRole("heading", { name: "Link unavailable" }),
    ).toBeVisible();
    await page.goto("/s/this-token-does-not-exist");
    await expect(
      page.getByRole("heading", { name: "Link unavailable" }),
    ).toBeVisible();
  });

  test("public hub share hides credentials and commands", async ({ page }) => {
    await page.goto("/s/demoShareAcmeHubReadOnlyToken2026");
    await expect(
      page.getByRole("heading", { name: "Acme Labs (hub)" }),
    ).toBeVisible();
    await expect(page.getByText("GitHub", { exact: true })).toBeVisible();
    const body = (await page.content()).toLowerCase();
    expect(body).not.toContain("ghp_demo_seed_github_token");
    expect(body).not.toContain("xoxb-demo-seed-slack-token");
    expect(body).not.toContain("legacy-server.js");
    expect(body).not.toContain("postgresql://demo:demo");
  });
});
