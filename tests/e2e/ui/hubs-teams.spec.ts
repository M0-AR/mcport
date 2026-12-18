import { expect, test } from "@playwright/test";
import { ACME_HUB, signInPage, unique } from "../helpers";

test.describe("hubs and teams UI", () => {
  test.beforeEach(async ({ page }) => {
    await signInPage(page);
    await page.request.put("/api/hubs", { data: { hubId: ACME_HUB } });
  });

  test("create a hub and switch back to Acme Labs", async ({ page }) => {
    const name = unique("UI Hub");
    await page.goto("/hubs");
    await expect(page.getByRole("heading", { name: "Hubs" })).toBeVisible();
    await page.getByLabel("Name").fill(name);
    await page.getByRole("button", { name: "Create hub" }).click();
    await expect(
      page.getByText(`Created hub "${name}" and made it active.`),
    ).toBeVisible();
    await expect(
      page.getByRole("main").getByText(name, { exact: true }),
    ).toBeVisible();

    const acmeRow = page
      .getByRole("main")
      .getByText("Acme Labs", { exact: true })
      .locator("xpath=../../../..");
    await acmeRow.getByRole("button", { name: "Switch" }).click();
    await expect(page.getByText('Switched to "Acme Labs".')).toBeVisible();
    await expect(
      page.getByRole("main").getByText("Acme Labs", { exact: true }),
    ).toBeVisible();
  });

  test("owner sees members and can create an invite link", async ({ page }) => {
    const email = `${unique("invitee")}@example.test`;
    await page.goto("/teams");
    await expect(page.getByRole("heading", { name: "Teams" })).toBeVisible();
    await expect(
      page.getByRole("main").getByText("Maya Chen", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("main").getByText("Priya Shah", { exact: true }),
    ).toBeVisible();

    await page.getByLabel("Email").fill(email);
    await page.getByRole("button", { name: "Create invite" }).click();
    await expect(page.getByText("Invite link")).toBeVisible();
    const link = page.locator("code", { hasText: "/invite/" });
    await expect(link).toBeVisible();
    const url = (await link.textContent())!.trim();
    expect(url).toContain("/invite/");

    await page.goto(url);
    await expect(
      page.getByRole("heading", { name: "Join a team hub" }),
    ).toBeVisible();
  });

  test("member cannot invite or manage the team", async ({ page }) => {
    await signInPage(page, "member@demo.mcport.dev");
    await page.request.put("/api/hubs", { data: { hubId: ACME_HUB } });
    await page.goto("/teams");
    await expect(page.getByRole("heading", { name: "Teams" })).toBeVisible();
    await expect(page.getByText("Maya Chen")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Create invite" }),
    ).toHaveCount(0);
  });
});
