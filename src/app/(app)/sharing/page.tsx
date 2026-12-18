import { SharingClient } from "@/components/sharing-client";
import { getActiveHub, getHubRole } from "@/lib/hubs";
import { listServersWithCounts } from "@/lib/servers";
import { requireUser } from "@/lib/session";
import { listShares } from "@/lib/shares";

export const dynamic = "force-dynamic";

export default async function SharingPage() {
  const user = await requireUser();
  const hub = await getActiveHub(user.id);
  const role = getHubRole(user.id, hub) ?? "member";
  const canManage = role === "owner" || role === "admin";
  return (
    <SharingClient
      hubName={hub.name}
      canManage={canManage}
      shares={canManage ? listShares(hub.id) : []}
      servers={
        canManage
          ? listServersWithCounts(hub.id).map(({ id, name }) => ({ id, name }))
          : []
      }
    />
  );
}
