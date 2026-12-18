import { expect, test, request as playwrightRequest } from "@playwright/test";
import {
  ACME_HUB,
  BASE_URL,
  MEMBER,
  jsonOf,
  newSession,
  seed,
  signUpUser,
  switchHub,
  unique,
} from "../helpers";

type TeamMember = { id: string; userId: string; email: string; role: string };

test.describe("team", () => {
  test("invite, signup, accept, role change, remove, error paths", async () => {
    const owner = await newSession();
    const inviteEmail = `${unique("invitee")}@example.test`;
    let invitee: Awaited<ReturnType<typeof signUpUser>> | null = null;
    try {
      await switchHub(owner, ACME_HUB);

      const invited = await owner.post("/api/team", {
        data: { email: inviteEmail, role: "member" },
      });
      expect(invited.status()).toBe(201);
      const inviteBody = await jsonOf<{ invite: { email: string }; invitePath: string }>(
        invited,
      );
      expect(inviteBody.invite.email).toBe(inviteEmail);
      expect(inviteBody.invitePath).toMatch(/^\/invite\//);
      const token = inviteBody.invitePath.slice("/invite/".length);

      const badRole = await owner.post("/api/team", {
        data: { email: `${unique("badrole")}@example.test`, role: "owner" },
      });
      expect(badRole.status()).toBe(400);

      const invalidEmail = await owner.post("/api/team", {
        data: { email: "not-an-email", role: "member" },
      });
      expect(invalidEmail.status()).toBe(400);

      invitee = await signUpUser(inviteEmail, "Invited Person");
      const accepted = await invitee.post("/api/team/accept", {
        data: { token },
      });
      expect(accepted.status()).toBe(200);
      expect(await jsonOf<{ ok: boolean; hubId: string }>(accepted)).toEqual({
        ok: true,
        hubId: ACME_HUB,
      });

      const reaccept = await invitee.post("/api/team/accept", {
        data: { token },
      });
      expect(reaccept.status()).toBe(400);
      expect((await reaccept.text()).toLowerCase()).toContain("already used");

      const inviteeHubs = await jsonOf<{ hubs: { id: string }[] }>(
        await invitee.get("/api/hubs"),
      );
      expect(inviteeHubs.hubs.map((hub) => hub.id)).toContain(ACME_HUB);

      await switchHub(invitee, ACME_HUB);
      const memberView = await jsonOf<{ role: string; invites: unknown[] }>(
        await invitee.get("/api/team"),
      );
      expect(memberView.role).toBe("member");
      expect(memberView.invites).toEqual([]);

      const memberCannotInvite = await invitee.post("/api/team", {
        data: { email: `${unique("nope")}@example.test`, role: "member" },
      });
      expect(memberCannotInvite.status()).toBe(403);

      const team = await jsonOf<{ members: TeamMember[]; invites: unknown[] }>(
        await owner.get("/api/team"),
      );
      const newcomer = team.members.find(
        (member) => member.email === inviteEmail,
      )!;
      expect(newcomer.role).toBe("member");

      const promote = await owner.patch("/api/team", {
        data: { memberId: newcomer.id, role: "admin" },
      });
      expect(promote.status()).toBe(200);

      const inviteeAsAdmin = await jsonOf<{ role: string }>(
        await invitee.get("/api/team"),
      );
      expect(inviteeAsAdmin.role).toBe("admin");

      const adminCannotChangeRoles = await invitee.patch("/api/team", {
        data: { memberId: "demo-member-acme-member", role: "admin" },
      });
      expect(adminCannotChangeRoles.status()).toBe(403);

      const adminCannotRemoveAdmin = await invitee.delete(
        "/api/team?memberId=demo-member-acme-admin",
      );
      expect(adminCannotRemoveAdmin.status()).toBe(403);

      const ownerCannotChangeOwner = await owner.patch("/api/team", {
        data: { memberId: "demo-member-acme-owner", role: "admin" },
      });
      expect(ownerCannotChangeOwner.status()).toBe(403);

      const remove = await owner.delete(`/api/team?memberId=${newcomer.id}`);
      expect(remove.status()).toBe(200);
      const teamAfter = await jsonOf<{ members: TeamMember[] }>(
        await owner.get("/api/team"),
      );
      expect(teamAfter.members.map((member) => member.email)).not.toContain(
        inviteEmail,
      );
    } finally {
      await owner.dispose();
      if (invitee) await invitee.dispose();
    }
  });

  test("invite error paths: wrong email, unknown token, expired seed invite", async () => {
    const owner = await newSession();
    const wrongUser = await signUpUser(
      `${unique("wrong")}@example.test`,
      "Wrong User",
    );
    try {
      await switchHub(owner, ACME_HUB);
      const invitation = await owner.post("/api/team", {
        data: { email: `${unique("intended")}@example.test`, role: "member" },
      });
      const token = (await jsonOf<{ invitePath: string }>(invitation)).invitePath.slice(
        "/invite/".length,
      );

      const wrong = await wrongUser.post("/api/team/accept", {
        data: { token },
      });
      expect(wrong.status()).toBe(403);

      const unknown = await owner.post("/api/team/accept", {
        data: { token: "definitely-not-a-valid-token" },
      });
      expect(unknown.status()).toBe(404);

      const expiredInvite = seed().invites.find(
        (invite) => invite.email === "expired@demo.mcport.dev",
      );
      expect(expiredInvite).toBeTruthy();
      const expired = await owner.post("/api/team/accept", {
        data: { token: expiredInvite!.token },
      });
      expect(expired.status()).toBe(400);
      expect((await expired.text()).toLowerCase()).toContain("expired");

      const anonymous = await playwrightRequest.newContext({ baseURL: BASE_URL });
      try {
        const response = await anonymous.post("/api/team/accept", {
          data: { token },
        });
        expect(response.status()).toBe(401);
      } finally {
        await anonymous.dispose();
      }
    } finally {
      await owner.dispose();
      await wrongUser.dispose();
    }
  });

  test("member cannot manage the team or list invites", async () => {
    const member = await newSession(MEMBER);
    try {
      await switchHub(member, ACME_HUB);
      const team = await jsonOf<{ role: string; invites: unknown[] }>(
        await member.get("/api/team"),
      );
      expect(team.role).toBe("member");
      expect(team.invites).toEqual([]);

      expect(
        (
          await member.post("/api/team", {
            data: { email: `${unique("m")}@example.test`, role: "member" },
          })
        ).status(),
      ).toBe(403);
      expect(
        (await member.patch("/api/team", { data: { memberId: "demo-member-acme-member", role: "admin" } })).status(),
      ).toBe(403);
      expect(
        (await member.delete("/api/team?memberId=demo-member-acme-analyst")).status(),
      ).toBe(403);
    } finally {
      await member.dispose();
    }
  });
});

test.describe("shares", () => {
  test("create, view public page, revoke; member forbidden", async () => {
    const owner = await newSession();
    const anonymous = await playwrightRequest.newContext({ baseURL: BASE_URL });
    const member = await newSession(MEMBER);
    try {
      await switchHub(owner, ACME_HUB);
      await switchHub(member, ACME_HUB);

      expect((await member.get("/api/shares")).status()).toBe(403);
      expect((await member.post("/api/shares", { data: {} })).status()).toBe(403);

      const listed = await jsonOf<{
        shares: { id: string; label: string; revokedAt: number | null }[];
      }>(await owner.get("/api/shares"));
      expect(listed.shares.map((share) => share.id)).toEqual(
        expect.arrayContaining(["demo-share-acme-hub", "demo-share-github"]),
      );

      const hubShare = await owner.post("/api/shares", { data: {} });
      expect(hubShare.status()).toBe(201);
      const hubShareBody = await jsonOf<{
        share: { id: string; scope: string };
        sharePath: string;
      }>(hubShare);
      expect(hubShareBody.share.scope).toBe("hub");
      expect(hubShareBody.sharePath).toMatch(/^\/s\//);

      const publicHub = await anonymous.get(hubShareBody.sharePath);
      expect(publicHub.status()).toBe(200);
      const hubHtml = await publicHub.text();
      expect(hubHtml).toContain("Acme Labs");
      expect(hubHtml).toContain("GitHub");
      expect(hubHtml).toContain("Linear");
      expect(hubHtml).not.toContain("Staging");
      expect(hubHtml).not.toContain("demo-slack-client-secret");
      expect(hubHtml).not.toContain("xoxb-demo-seed-slack-token");
      expect(hubHtml).not.toContain("postgresql://demo:demo");

      const serverShare = await owner.post("/api/shares", {
        data: { serverId: "demo-srv-github" },
      });
      expect(serverShare.status()).toBe(201);
      const serverShareBody = await jsonOf<{
        share: { id: string; scope: string };
        sharePath: string;
      }>(serverShare);
      expect(serverShareBody.share.scope).toBe("server");

      const publicServer = await anonymous.get(serverShareBody.sharePath);
      expect(publicServer.status()).toBe(200);
      const serverHtml = await publicServer.text();
      expect(serverHtml).toContain("GitHub");
      expect(serverHtml).not.toContain("Linear");

      const revoked = await owner.delete(
        `/api/shares?id=${serverShareBody.share.id}`,
      );
      expect(revoked.status()).toBe(200);
      const publicAfterRevoke = await anonymous.get(serverShareBody.sharePath);
      expect(publicAfterRevoke.status()).toBe(200);
      expect(await publicAfterRevoke.text()).toContain("Link unavailable");

      await owner.delete(`/api/shares?id=${hubShareBody.share.id}`);

      const seedHubShare = seed().shares.find(
        (share) => share.id === "demo-share-sandbox-hub",
      )!;
      const publicSeed = await anonymous.get(
        `/s/${seedHubShare.token}`,
      );
      expect(publicSeed.status()).toBe(200);
      expect(await publicSeed.text()).toContain("Sandbox (hub)");

      const revokedSeedShare = seed().shares.find(
        (share) => share.id === "demo-share-linear-revoked",
      )!;
      const revokedHtml = await (
        await anonymous.get(`/s/${revokedSeedShare.token}`)
      ).text();
      expect(revokedHtml).toContain("Link unavailable");

      const missingServer = await owner.post("/api/shares", {
        data: { serverId: "demo-srv-does-not-exist" },
      });
      expect(missingServer.status()).toBe(404);
    } finally {
      await owner.dispose();
      await member.dispose();
      await anonymous.dispose();
    }
  });
});
