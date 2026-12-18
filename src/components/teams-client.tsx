"use client";

import { Copy, Loader2, MailPlus, Trash2, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  Badge,
  Notice,
  PageHeader,
  btn,
  inputClass,
  labelClass,
  surfaceClass,
} from "@/components/ui";
import { apiFetch } from "@/lib/client";
import { formatDateTime } from "@/lib/format";
import type { HubMemberRole } from "@/lib/db";
import type { TeamInvite, TeamMember } from "@/lib/teams";

export function TeamsClient({
  hubName,
  role,
  currentUserId,
  members,
  invites,
}: {
  hubName: string;
  role: HubMemberRole;
  currentUserId: string;
  members: TeamMember[];
  invites: TeamInvite[];
}) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"member" | "admin">("member");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [inviteUrl, setInviteUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const canManage = role === "owner" || role === "admin";

  async function invite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    setInviteUrl(null);
    try {
      const data = await apiFetch<{ invitePath: string }>("/api/team", {
        method: "POST",
        body: JSON.stringify({ email: email.trim(), role: inviteRole }),
      });
      const url = `${window.location.origin}${data.invitePath}`;
      setInviteUrl(url);
      setNotice(
        `Invite created. Share the link with ${email.trim()}; it expires in 7 days.`,
      );
      setEmail("");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not invite");
    } finally {
      setBusy(false);
    }
  }

  async function copyInvite() {
    if (!inviteUrl) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setNotice("Invite link copied.");
    } catch {
      setError("Could not copy the link");
    }
  }

  async function remove(member: TeamMember) {
    if (!window.confirm(`Remove ${member.email} from "${hubName}"?`)) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/team?memberId=${encodeURIComponent(member.id)}`, {
        method: "DELETE",
      });
      setNotice(`Removed ${member.email}.`);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not remove member");
    } finally {
      setBusy(false);
    }
  }

  async function changeRole(member: TeamMember, nextRole: string) {
    setBusy(true);
    setError(null);
    try {
      await apiFetch("/api/team", {
        method: "PATCH",
        body: JSON.stringify({ memberId: member.id, role: nextRole }),
      });
      setNotice(`Changed ${member.email} to ${nextRole}.`);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not change role");
    } finally {
      setBusy(false);
    }
  }

  async function revoke(inviteId: string) {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/team?inviteId=${encodeURIComponent(inviteId)}`, {
        method: "DELETE",
      });
      setNotice("Invite revoked.");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not revoke invite");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="Teams"
        description={`Manage who can use the "${hubName}" hub. Members share its servers, keys, and logs.`}
      />

      {notice ? <Notice>{notice}</Notice> : null}
      {error ? <Notice tone="red">{error}</Notice> : null}
      {inviteUrl ? (
        <div className={`${surfaceClass} mb-5 p-4`}>
          <p className="text-xs text-zinc-400">Invite link</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <code className="min-w-0 flex-1 break-all rounded-md border border-zinc-800 bg-zinc-950 px-2 py-1.5 font-mono text-xs text-zinc-300">
              {inviteUrl}
            </code>
            <button type="button" onClick={copyInvite} className={btn.secondary}>
              <Copy className="h-3.5 w-3.5" />
              Copy
            </button>
          </div>
        </div>
      ) : null}

      {canManage ? (
        <form onSubmit={invite} className={`${surfaceClass} mb-6 p-5`}>
          <h2 className="mb-4 text-sm font-semibold text-zinc-100">
            Invite a teammate
          </h2>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1">
              <label htmlFor="team-email" className={labelClass}>
                Email
              </label>
              <input
                id="team-email"
                type="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="teammate@example.com"
                className={inputClass}
              />
            </div>
            <div className="sm:w-40">
              <label htmlFor="team-role" className={labelClass}>
                Role
              </label>
              <select
                id="team-role"
                value={inviteRole}
                onChange={(event) =>
                  setInviteRole(event.target.value as "member" | "admin")
                }
                className={inputClass}
              >
                <option value="member">Member</option>
                <option value="admin">Admin</option>
              </select>
            </div>
            <button
              type="submit"
              disabled={busy}
              className={`${btn.primary} shrink-0`}
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <MailPlus className="h-4 w-4" />
              )}
              Create invite
            </button>
          </div>
        </form>
      ) : null}

      <div className={`${surfaceClass} mb-6 divide-y divide-zinc-800/70`}>
        {members.map((member) => {
          const isOwner = member.role === "owner";
          const canRemove =
            canManage &&
            !isOwner &&
            (role === "owner" || member.role !== "admin");
          return (
            <div
              key={member.id}
              className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-zinc-800 bg-zinc-950 text-zinc-400">
                  <UserRound className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-zinc-100">
                    {member.name || member.email || "Unknown user"}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-zinc-500">
                    {member.email}
                    {member.userId === currentUserId ? " (you)" : ""}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {role === "owner" && !isOwner ? (
                  <select
                    aria-label={`Role for ${member.name || member.email || "member"}`}
                    value={member.role}
                    onChange={(event) => changeRole(member, event.target.value)}
                    disabled={busy}
                    className="rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1.5 text-xs text-zinc-200"
                  >
                    <option value="member">Member</option>
                    <option value="admin">Admin</option>
                  </select>
                ) : (
                  <Badge tone={isOwner ? "emerald" : member.role === "admin" ? "sky" : "zinc"}>
                    {member.role}
                  </Badge>
                )}
                {canRemove ? (
                  <button
                    type="button"
                    onClick={() => remove(member)}
                    disabled={busy}
                    className={btn.danger}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove
                  </button>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>

      {invites.length > 0 ? (
        <div className={`${surfaceClass} divide-y divide-zinc-800/70`}>
          <div className="px-5 py-3">
            <h2 className="text-sm font-semibold text-zinc-100">
              Pending invites
            </h2>
          </div>
          {invites.map((inviteRow) => (
            <div
              key={inviteRow.id}
              className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
            >
              <div>
                <p className="text-sm text-zinc-200">{inviteRow.email}</p>
                <p className="mt-0.5 text-xs text-zinc-500">
                  {inviteRow.role} · expires {formatDateTime(inviteRow.expiresAt)}
                </p>
              </div>
              {canManage ? (
                <button
                  type="button"
                  onClick={() => revoke(inviteRow.id)}
                  disabled={busy}
                  className={btn.secondary}
                >
                  Revoke
                </button>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
