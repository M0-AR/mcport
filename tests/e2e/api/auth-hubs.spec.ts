import { expect, test, request as playwrightRequest } from "@playwright/test";
import { BASE_URL, jsonOf, newSession, signUpUser, unique } from "../helpers";

test.describe("auth", () => {
  test("protected API routes reject anonymous requests", async () => {
    const context = await playwrightRequest.newContext({ baseURL: BASE_URL });
    try {
      const getRoutes = [
        "/api/hubs",
        "/api/keys",
        "/api/servers",
        "/api/team",
        "/api/shares",
        "/api/providers",
        "/api/notifications",
        "/api/logs",
        "/api/files",
        "/api/playground/tools",
        "/api/playground/models?provider=anthropic",
      ];
      for (const route of getRoutes) {
        const response = await context.get(route);
        expect(response.status(), `GET ${route}`).toBe(401);
      }
      const keyCreate = await context.post("/api/keys", {
        data: { label: "anonymous" },
      });
      expect(keyCreate.status()).toBe(401);
      const hubCreate = await context.post("/api/hubs", {
        data: { name: "anonymous" },
      });
      expect(hubCreate.status()).toBe(401);
      const rating = await context.post("/api/ratings", {
        data: { catalogId: "github", rating: 5 },
      });
      expect(rating.status()).toBe(401);
    } finally {
      await context.dispose();
    }
  });

  test("sign-up, session cookie, sign-out, wrong password, sign-in", async () => {
    const email = `${unique("signup")}@example.test`;
    const context = await playwrightRequest.newContext({ baseURL: BASE_URL });
    try {
      const signup = await context.post("/api/auth/sign-up/email", {
        data: { email, name: "Signup Tester", password: "Passw0rd!e2e" },
      });
      expect(signup.status()).toBe(200);

      const hubs = await jsonOf<{
        hubs: { id: string; name: string }[];
        activeHubId: string;
      }>(await context.get("/api/hubs"));
      expect(hubs.hubs.length).toBe(1);
      expect(hubs.activeHubId).toBe(hubs.hubs[0].id);

      const session = await jsonOf<{ user: { email: string; name: string } }>(
        await context.get("/api/auth/get-session"),
      );
      expect(session.user.email).toBe(email);
      expect(session.user.name).toBe("Signup Tester");

      const signout = await context.post("/api/auth/sign-out", {
        data: {},
        headers: { origin: BASE_URL },
      });
      expect(signout.ok()).toBe(true);
      expect((await context.get("/api/hubs")).status()).toBe(401);

      const wrong = await context.post("/api/auth/sign-in/email", {
        data: { email, password: "wrong-password-123" },
      });
      expect(wrong.status()).toBe(401);

      const signin = await context.post("/api/auth/sign-in/email", {
        data: { email, password: "Passw0rd!e2e" },
      });
      expect(signin.ok()).toBe(true);
      expect((await context.get("/api/hubs")).status()).toBe(200);
    } finally {
      await context.dispose();
    }
  });

  test("demo accounts can sign in and outsider is isolated to own hub", async () => {
    const owner = await newSession("owner@demo.mcport.dev");
    const outsider = await newSession("outsider@demo.mcport.dev");
    try {
      const ownerHubs = await jsonOf<{ hubs: { id: string }[] }>(
        await owner.get("/api/hubs"),
      );
      const outsiderHubs = await jsonOf<{ hubs: { id: string }[] }>(
        await outsider.get("/api/hubs"),
      );
      expect(ownerHubs.hubs.map((hub) => hub.id)).toEqual(
        expect.arrayContaining(["demo-hub-acme", "demo-hub-sandbox"]),
      );
      expect(outsiderHubs.hubs.map((hub) => hub.id)).toEqual(["demo-hub-outsider"]);

      const ownerServers = await jsonOf<{ servers: { id: string }[] }>(
        await owner.get("/api/servers"),
      );
      expect(ownerServers.servers.map((server) => server.id)).toContain(
        "demo-srv-github",
      );

      const forbiddenRename = await outsider.patch("/api/hubs", {
        data: { hubId: "demo-hub-acme", name: "Hijacked" },
      });
      expect([403, 404]).toContain(forbiddenRename.status());

      const hiddenServer = await outsider.get("/api/servers/demo-srv-github");
      expect([403, 404]).toContain(hiddenServer.status());
    } finally {
      await owner.dispose();
      await outsider.dispose();
    }
  });
});

test.describe("hubs", () => {
  test("create, list, rename, switch, duplicate name, delete with confirmation", async () => {
    const context = await signUpUser(
      `${unique("hubs")}@example.test`,
      "Hub Tester",
    );
    try {
      const firstName = unique("Alpha");
      const created = await context.post("/api/hubs", {
        data: { name: firstName },
      });
      expect(created.status()).toBe(201);
      const { hub } = await jsonOf<{ hub: { id: string; name: string } }>(created);
      expect(hub.name).toBe(firstName);

      const duplicate = await context.post("/api/hubs", {
        data: { name: firstName.toUpperCase() },
      });
      expect(duplicate.status()).toBe(400);

      const secondName = unique("Beta");
      const second = await context.post("/api/hubs", {
        data: { name: secondName },
      });
      expect(second.status()).toBe(201);
      const secondHub = (await jsonOf<{ hub: { id: string } }>(second)).hub;

      const renamedName = unique("Gamma");
      const renamed = await context.patch("/api/hubs", {
        data: { hubId: secondHub.id, name: renamedName },
      });
      expect(renamed.status()).toBe(200);
      expect(
        (await jsonOf<{ hub: { name: string } }>(renamed)).hub.name,
      ).toBe(renamedName);

      const hubsAfter = await jsonOf<{
        hubs: { id: string; name: string }[];
        activeHubId: string;
      }>(await context.get("/api/hubs"));
      expect(hubsAfter.hubs).toHaveLength(3);
      expect(hubsAfter.activeHubId).toBe(secondHub.id);

      const badConfirm = await context.delete(
        `/api/hubs?hubId=${secondHub.id}&confirm=wrong`,
      );
      expect(badConfirm.status()).toBe(400);

      const deleted = await context.delete(
        `/api/hubs?hubId=${secondHub.id}&confirm=${encodeURIComponent(renamedName)}`,
      );
      expect(deleted.status()).toBe(200);
      const hubsFinal = await jsonOf<{ hubs: { id: string }[] }>(
        await context.get("/api/hubs"),
      );
      expect(hubsFinal.hubs).toHaveLength(2);
      expect(hubsFinal.hubs.map((item) => item.id)).not.toContain(secondHub.id);

      const nameError = await context.post("/api/hubs", { data: { name: " " } });
      expect(nameError.status()).toBe(400);
    } finally {
      await context.dispose();
    }
  });
});
