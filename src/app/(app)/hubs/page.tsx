import { HubsClient } from "@/components/hubs-client";
import { getActiveHub, getHubRole, listHubs } from "@/lib/hubs";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function HubsPage() {
  const user = await requireUser();
  const active = await getActiveHub(user.id);
  const hubs = listHubs(user.id);
  const roles = Object.fromEntries(
    hubs.map((hub) => [hub.id, getHubRole(user.id, hub) ?? "member"]),
  );
  return (
    <HubsClient hubs={hubs} activeHubId={active.id} roles={roles} />
  );
}
