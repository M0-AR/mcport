import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { ACME_HUB, signInPage } from "../helpers";

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function expectNoSeriousViolations(page: Page, label: string): Promise<void> {
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  const serious = results.violations.filter(
    (violation) => violation.impact === "critical" || violation.impact === "serious",
  );
  const summary = serious.map((violation) => ({
    id: violation.id,
    impact: violation.impact,
    help: violation.help,
    targets: violation.nodes.map((node) => node.target).slice(0, 5),
  }));
  expect(serious, `${label}: ${JSON.stringify(summary, null, 2)}`).toEqual([]);
}

const PUBLIC_PAGES = [
  "/",
  "/preview.html",
  "/login",
  "/register",
  "/documentation",
  "/pricing",
  "/terms",
  "/privacy",
  "/contact",
  "/commercial-disclosure",
  "/search",
  "/s/demoShareAcmeHubReadOnlyToken2026",
  "/invite/demoInviteAcmeNewcomerToken2026",
];

const APP_PAGES = [
  "/dashboard",
  "/servers",
  "/keys",
  "/teams",
  "/sharing",
  "/hubs",
  "/providers",
  "/playground",
  "/catalog",
  "/logs",
  "/notifications",
  "/search",
];

test.describe("accessibility: public pages", () => {
  for (const path of PUBLIC_PAGES) {
    test(`axe ${path}`, async ({ page }) => {
      await page.goto(path);
      await expectNoSeriousViolations(page, path);
    });
  }
});

test.describe("accessibility: signed-in pages", () => {
  test.beforeEach(async ({ page }) => {
    await signInPage(page);
    await page.request.put("/api/hubs", { data: { hubId: ACME_HUB } });
  });

  for (const path of APP_PAGES) {
    test(`axe ${path}`, async ({ page }) => {
      await page.goto(path);
      await expectNoSeriousViolations(page, path);
    });
  }
});
