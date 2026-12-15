import { ServersClient } from "@/components/servers-client";
import { getOrCreateHub } from "@/lib/hubs";
import { requireUser } from "@/lib/session";
import { listServersWithCounts, serializeServer } from "@/lib/servers";

export const dynamic = "force-dynamic";

export default async function ServersPage() {
  const user = await requireUser();
  const hub = getOrCreateHub(user.id);
  const servers = listServersWithCounts(hub.id).map(serializeServer);
  return <ServersClient servers={servers} />;
}
