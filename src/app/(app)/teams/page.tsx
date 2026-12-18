import { TeamsClient } from "@/components/teams-client";
import { getActiveHub, getHubRole } from "@/lib/hubs";
import { requireUser } from "@/lib/session";
import { listInvites, listMembers } from "@/lib/teams";

export const dynamic = "force-dynamic";

export default async function TeamsPage() {
  const user = await requireUser();
  const hub = await getActiveHub(user.id);
  const role = getHubRole(user.id, hub) ?? "member";
  const canManage = role === "owner" || role === "admin";
  return (
    <TeamsClient
      hubName={hub.name}
      role={role}
      currentUserId={user.id}
      members={listMembers(hub.id)}
      invites={canManage ? listInvites(hub.id) : []}
    />
  );
}
