import { ProvidersClient } from "@/components/providers-client";
import { getActiveHub, getHubRole } from "@/lib/hubs";
import { listProviderKeys } from "@/lib/providers";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function ProvidersPage() {
  const user = await requireUser();
  const hub = await getActiveHub(user.id);
  const role = getHubRole(user.id, hub) ?? "member";
  return (
    <ProvidersClient
      hubName={hub.name}
      keys={listProviderKeys(hub.id)}
      canManage={role === "owner" || role === "admin"}
    />
  );
}
