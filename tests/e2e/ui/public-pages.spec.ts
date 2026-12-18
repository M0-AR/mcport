import { expect, test } from "@playwright/test";

test.describe("public pages", () => {
  const pages = [
    { path: "/", heading: /All Your MCPs/i },
    { path: "/documentation", heading: /Documentation/i },
    { path: "/pricing", heading: /Pricing/i },
    { path: "/terms", heading: /Terms of Service/i },
    { path: "/privacy", heading: /Privacy Policy/i },
    { path: "/contact", heading: /Contact Us/i },
    { path: "/commercial-disclosure", heading: /Commercial Disclosure/i },
    { path: "/login", heading: /Welcome back/i },
    { path: "/register", heading: /Create your account/i },
    { path: "/search", heading: /^Search$/ },
  ];

  for (const item of pages) {
    test(`${item.path} renders its heading`, async ({ page }) => {
      const response = await page.goto(item.path);
      expect(response?.status()).toBe(200);
      await expect(
        page.getByRole("heading", { level: 1, name: item.heading }),
      ).toBeVisible();
      const title = await page.title();
      expect(title.length).toBeGreaterThan(0);
    });
  }

  test("showcase preview is served, framed same-origin, and loads its assets", async ({ page, request }) => {
    const response = await page.goto("/preview.html");
    expect(response?.status()).toBe(200);
    await expect(
      page.getByRole("heading", { level: 1, name: /All your MCPs/ }),
    ).toBeVisible();
    const headers = response?.headers();
    expect(headers?.["content-security-policy"]).toContain("frame-ancestors 'self'");
    expect(headers?.["content-security-policy"]).toContain("https://m0-ar.github.io");
    expect(headers?.["x-frame-options"]).toBeUndefined();
    const asset = await request.get("/docs/assets/screens/dashboard.png");
    expect(asset.status()).toBe(200);
    expect(asset.headers()["content-type"]).toBe("image/png");
    const blocked = await request.get("/docs/assets/%2e%2e/package.json");
    expect(blocked.status()).toBe(404);
    const tourRatios = await page.locator(".tour-grid img").evaluateAll((images) =>
      images.map((image) => {
        const rect = image.getBoundingClientRect();
        return rect.height / rect.width;
      }),
    );
    expect(tourRatios).toHaveLength(6);
    for (const ratio of tourRatios) {
      expect(ratio).toBeGreaterThan(0.55);
      expect(ratio).toBeLessThan(0.7);
    }
  });

  test("invite page asks signed-out visitors to sign in", async ({ page }) => {
    await page.goto("/invite/demoInviteAcmeNewcomerToken2026");
    await expect(
      page.getByRole("heading", { name: "Join a team hub" }),
    ).toBeVisible();
    await expect(page.getByText(/Sign in with the email address/)).toBeVisible();
    await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
  });

  test("documentation covers gateway setup", async ({ page }) => {
    await page.goto("/documentation");
    const body = await page.textContent("body");
    expect(body).toContain("/api/mcp");
    expect(body).toContain("Authorization");
  });

  test("public header navigates between marketing pages", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "Pricing" }).first().click();
    await expect(page).toHaveURL(/\/pricing$/);
    await page.getByRole("link", { name: "Documentation" }).first().click();
    await expect(page).toHaveURL(/\/documentation$/);
  });
});
