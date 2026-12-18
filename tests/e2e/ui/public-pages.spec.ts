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
    const gif = await request.get("/docs/assets/demo.gif");
    expect(gif.status()).toBe(200);
    expect(gif.headers()["content-type"]).toBe("image/gif");
    const showcaseGif = page.locator(".showcase-gif img");
    await showcaseGif.scrollIntoViewIfNeeded();
    await expect.poll(() =>
      showcaseGif.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth),
    ).toBeGreaterThan(0);
    const gifDetails = await showcaseGif.evaluate((image: HTMLImageElement) => ({
      src: image.currentSrc,
      width: image.naturalWidth,
      height: image.naturalHeight,
    }));
    expect(gifDetails.src).toContain("/docs/assets/demo.gif");
    expect(gifDetails.width).toBe(960);
    expect(gifDetails.height).toBe(600);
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

  test("showcase tour screenshots open an accessible lightbox", async ({ page }) => {
    await page.goto("/preview.html");
    const triggers = page.getByRole("button", { name: /^Enlarge .+ screenshot$/ });
    await expect(triggers).toHaveCount(6);
    const servers = page.getByRole("button", { name: "Enlarge Servers screenshot" });
    await servers.click();
    const dialog = page.getByRole("dialog", { name: "Servers" });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText(
      "Register STDIO commands and remote HTTP endpoints side by side.",
    );
    const enlarged = dialog.locator("img");
    await expect.poll(() =>
      enlarged.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth),
    ).toBeGreaterThan(0);
    const details = await enlarged.evaluate((image: HTMLImageElement) => ({
      src: image.currentSrc,
      naturalWidth: image.naturalWidth,
      shownWidth: image.getBoundingClientRect().width,
    }));
    expect(details.src).toContain("/docs/assets/screens/servers.png");
    expect(details.naturalWidth).toBe(1440);
    expect(details.shownWidth).toBeGreaterThan(600);
    await expect(page.getByRole("button", { name: "Close enlarged screenshot" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(servers).toBeFocused();
    await expect(page.locator("body")).not.toHaveClass(/shot-open/);

    const catalog = page.getByRole("button", { name: "Enlarge Catalog screenshot" });
    await catalog.click();
    const catalogDialog = page.getByRole("dialog", { name: "Catalog" });
    await expect(catalogDialog).toContainText("Find a server, compare ratings, and add it to a hub.");
    await page.getByRole("button", { name: "Close enlarged screenshot" }).click();
    await expect(catalogDialog).toBeHidden();
    await expect(catalog).toBeFocused();
  });

  test("showcase browser sandbox runs the core workflow without a backend", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    await page.goto("/preview.html");
    await expect(page.locator("#demo-status-text")).toHaveText(
      "Sandbox ready. Nothing leaves this page.",
    );

    await page.getByRole("tab", { name: "Servers", exact: true }).click();
    await expect(page.getByRole("tab", { name: "Servers", exact: true })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await page.getByRole("button", { name: "Add server", exact: true }).click();
    await page.getByLabel("Name", { exact: true }).fill("Sentry");
    await page.getByLabel("Command or URL", { exact: true }).fill("sentry.example/mcp");
    await page.getByRole("button", { name: "Add server", exact: true }).click();
    await expect(page.getByRole("alert")).toHaveText(
      "HTTP servers need an http:// or https:// URL.",
    );
    await page.getByLabel("Command or URL", { exact: true }).fill("https://sentry.example/mcp");
    await page.getByRole("button", { name: "Add server", exact: true }).click();
    await expect(page.locator("#demo-status-text")).toHaveText(
      "Sentry added with no tools yet. Run Discover to add sample tools.",
    );
    const sentry = page
      .locator("[data-server-card]")
      .filter({ has: page.getByRole("heading", { name: "Sentry", exact: true }) });
    await expect(sentry).toBeVisible();
    await sentry.getByRole("button", { name: "Discover", exact: true }).click();
    await expect(page.locator("#demo-status-text")).toHaveText(
      "Discovered 2 sample tools for Sentry.",
    );
    await expect(sentry).toContainText("2 tools");

    await page.getByRole("tab", { name: "Playground", exact: true }).click();
    const args = page.getByLabel("Tool arguments as JSON");
    await args.fill("{bad");
    await page.getByRole("button", { name: "Run tool", exact: true }).click();
    await expect(page.getByRole("alert")).toHaveText(
      'Arguments must be valid JSON. Example: {"query": "mcp gateway"}',
    );
    await args.fill('{"query": "release notes"}');
    await page.getByRole("button", { name: "Run tool", exact: true }).click();
    await expect(page.locator(".sb-result")).toContainText("Found 3 sample repositories for");
    await expect(page.locator(".sb-result")).toContainText("release notes");

    await page.getByRole("tab", { name: "API keys", exact: true }).click();
    await page.getByRole("button", { name: "New key", exact: true }).click();
    await page.getByLabel("Key name", { exact: true }).fill("Release test");
    await page.getByRole("button", { name: "Create key", exact: true }).click();
    await expect(page.locator(".sb-secret code")).toHaveText(/^mcport_demo_[0-9a-f]{16}$/);
    await expect(page.locator("#demo-status-text")).toHaveText(
      "Created Release test. Copy the secret now; it will not be shown again.",
    );

    await page.getByRole("button", { name: "Reset demo", exact: true }).click();
    await expect(page.locator("#demo-status-text")).toHaveText(
      "Sandbox reset to the starting Acme Labs workspace.",
    );
    await expect(page.getByRole("tab", { name: "Dashboard", exact: true })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(page.getByRole("heading", { name: "Sentry", exact: true })).toHaveCount(0);
    expect(errors).toEqual([]);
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

  test("public pages present commercial licensing and no MIT claims", async ({ page }) => {
    const bodies = new Map<string, string>();
    for (const path of [...pages.map((item) => item.path), "/preview.html"]) {
      const response = await page.goto(path);
      expect(response?.status(), path).toBe(200);
      const body = await page.locator("body").innerText();
      bodies.set(path, body);
      expect(body, path).not.toMatch(/\bMIT\b/);
    }
    for (const path of ["/pricing", "/terms", "/contact", "/commercial-disclosure", "/preview.html"]) {
      expect(bodies.get(path), path).toMatch(/commercial licen[cs]e/i);
    }
  });
});
