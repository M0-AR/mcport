import { ServersClient } from "@/components/servers-client";
import { accessibleServerIds, isHubManager } from "@/lib/access";
import { getActiveHub, getHubRole } from "@/lib/hubs";
import { requireUser } from "@/lib/session";
import { listServersWithCounts, serializeServer } from "@/lib/servers";

export const dynamic = "force-dynamic";

export default async function ServersPage() {
  const user = await requireUser();
  const hub = await getActiveHub(user.id);
  const allowed = accessibleServerIds(user.id, hub);
  const servers = listServersWithCounts(hub.id)
    .filter((server) => allowed === null || allowed.has(server.id))
    .map(serializeServer);
  const canManage = isHubManager(getHubRole(user.id, hub));
  return <ServersClient servers={servers} canManage={canManage} />;
}
