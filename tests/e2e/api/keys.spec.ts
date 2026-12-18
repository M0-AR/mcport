import { expect, test } from "@playwright/test";
import {
  ACME_HUB,
  SANDBOX_HUB,
  MEMBER,
  gatewayRequest,
  jsonOf,
  newSession,
  signUpUser,
  switchHub,
  unique,
} from "../helpers";

type KeyView = {
  id: string;
  label: string;
  hubId: string;
  prefix: string;
  last4: string;
  revokedAt: number | null;
};

test.describe("API keys", () => {
  test("full lifecycle: create, rename, rotate, revoke, cross-user isolation", async () => {
    const email = `${unique("keys")}@example.test`;
    const context = await signUpUser(email, "Key Owner");
    const other = await signUpUser(`${unique("keys-other")}@example.test`, "Other");
    try {
      const created = await context.post("/api/keys", {
        data: { label: "Primary" },
      });
      expect(created.status()).toBe(201);
      const createdBody = await jsonOf<{
        key: KeyView;
        secret: string;
      }>(created);
      const key = createdBody.key;
      const secret = createdBody.secret;
      expect(secret.startsWith("mcport_")).toBe(true);
      expect(key.label).toBe("Primary");

      const listed = await jsonOf<{ keys: KeyView[] }>(await context.get("/api/keys"));
      expect(listed.keys.map((item) => item.id)).toContain(key.id);

      const missingLabel = await context.post("/api/keys", { data: { label: "" } });
      expect(missingLabel.status()).toBe(400);

      const renamed = await context.patch(`/api/keys/${key.id}`, {
        data: { label: "Renamed key" },
      });
      expect(renamed.status()).toBe(200);
      expect((await jsonOf<{ key: KeyView }>(renamed)).key.label).toBe("Renamed key");

      const rotated = await context.patch(`/api/keys/${key.id}`, {
        data: { rotate: true },
      });
      expect(rotated.status()).toBe(200);
      const rotatedBody = await jsonOf<{ key: KeyView; secret: string }>(rotated);
      expect(rotatedBody.secret).not.toBe(secret);
      const newSecret = rotatedBody.secret;

      const oldSecretCall = await gatewayRequest(context, {
        apiKey: secret,
        body: { jsonrpc: "2.0", id: 1, method: "ping" },
      });
      expect(oldSecretCall.status).toBe(401);

      const newSecretCall = await gatewayRequest(context, {
        apiKey: newSecret,
        body: { jsonrpc: "2.0", id: 1, method: "ping" },
      });
      expect(newSecretCall.status).not.toBe(401);

      const otherDelete = await other.delete(`/api/keys/${key.id}`);
      expect(otherDelete.status()).toBe(404);

      const revoked = await context.delete(`/api/keys/${key.id}`);
      expect(revoked.status()).toBe(200);
      expect((await jsonOf<{ key: KeyView }>(revoked)).key.revokedAt).toBeTruthy();

      const revokedCall = await gatewayRequest(context, {
        apiKey: newSecret,
        body: { jsonrpc: "2.0", id: 1, method: "ping" },
      });
      expect(revokedCall.status).toBe(401);

      const rotateRevoked = await context.patch(`/api/keys/${key.id}`, {
        data: { rotate: true },
      });
      expect(rotateRevoked.status()).toBe(400);
    } finally {
      await context.dispose();
      await other.dispose();
    }
  });

  test("owner can move a key between own hubs; member cannot move", async () => {
    const context = await signUpUser(`${unique("move")}@example.test`, "Mover");
    try {
      const initialHubs = await jsonOf<{ hubs: { id: string }[]; activeHubId: string }>(
        await context.get("/api/hubs"),
      );
      const homeHub = initialHubs.activeHubId;
      const created = await context.post("/api/keys", { data: { label: "Movable" } });
      const { key, secret } = await jsonOf<{ key: KeyView; secret: string }>(created);

      const second = await context.post("/api/hubs", {
        data: { name: unique("Second Hub") },
      });
      const targetHub = (await jsonOf<{ hub: { id: string } }>(second)).hub;

      await switchHub(context, homeHub);
      const moved = await context.patch(`/api/keys/${key.id}`, {
        data: { hubId: targetHub.id, label: "Moved key" },
      });
      expect(moved.status()).toBe(200);
      expect((await jsonOf<{ key: KeyView }>(moved)).key.label).toBe("Moved key");

      const homeKeys = await jsonOf<{ keys: KeyView[] }>(await context.get("/api/keys"));
      expect(homeKeys.keys.map((item) => item.id)).not.toContain(key.id);

      await switchHub(context, targetHub.id);
      const targetKeys = await jsonOf<{ keys: KeyView[] }>(await context.get("/api/keys"));
      expect(targetKeys.keys.map((item) => item.id)).toContain(key.id);

      const stillWorks = await gatewayRequest(context, {
        apiKey: secret,
        body: { jsonrpc: "2.0", id: 1, method: "ping" },
      });
      expect(stillWorks.status).not.toBe(401);
    } finally {
      await context.dispose();
    }
  });

  test("member can manage own keys but not other members' keys", async () => {
    const member = await newSession(MEMBER);
    try {
      const hubs = await jsonOf<{ hubs: { id: string }[] }>(
        await member.get("/api/hubs"),
      );
      expect(hubs.hubs.map((hub) => hub.id)).toEqual(
        expect.arrayContaining([ACME_HUB, SANDBOX_HUB]),
      );
      await switchHub(member, ACME_HUB);

      const created = await member.post("/api/keys", {
        data: { label: unique("Priya key") },
      });
      expect(created.status()).toBe(201);
      const ownKey = (await jsonOf<{ key: KeyView }>(created)).key;

      const renameOther = await member.patch("/api/keys/demo-key-acme-owner", {
        data: { label: "Hijacked" },
      });
      expect(renameOther.status()).toBe(403);

      const revokeOther = await member.delete("/api/keys/demo-key-acme-owner");
      expect(revokeOther.status()).toBe(403);

      const rotateOther = await member.patch("/api/keys/demo-key-acme-owner", {
        data: { rotate: true },
      });
      expect(rotateOther.status()).toBe(403);

      const moveOwn = await member.patch(`/api/keys/${ownKey.id}`, {
        data: { hubId: SANDBOX_HUB },
      });
      expect(moveOwn.status()).toBe(403);

      const renameOwn = await member.patch(`/api/keys/${ownKey.id}`, {
        data: { label: "Priya renamed" },
      });
      expect(renameOwn.status()).toBe(200);

      const revokeOwn = await member.delete(`/api/keys/${ownKey.id}`);
      expect(revokeOwn.status()).toBe(200);
    } finally {
      await member.dispose();
    }
  });

  test("keys are scoped to the active hub", async () => {
    const owner = await newSession();
    try {
      await switchHub(owner, ACME_HUB);
      const acmeKeys = await jsonOf<{ keys: KeyView[] }>(await owner.get("/api/keys"));
      expect(acmeKeys.keys.map((key) => key.id)).toContain("demo-key-acme-owner");
      expect(acmeKeys.keys.map((key) => key.id)).not.toContain("demo-key-sandbox-owner");

      const sandboxKeyFromAcme = await owner.delete("/api/keys/demo-key-sandbox-owner");
      expect(sandboxKeyFromAcme.status()).toBe(404);

      await switchHub(owner, SANDBOX_HUB);
      const sandboxKeys = await jsonOf<{ keys: KeyView[] }>(
        await owner.get("/api/keys"),
      );
      expect(sandboxKeys.keys.map((key) => key.id)).toContain("demo-key-sandbox-owner");
      expect(sandboxKeys.keys.map((key) => key.id)).not.toContain("demo-key-acme-owner");
    } finally {
      await owner.dispose();
    }
  });
});
