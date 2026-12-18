import { KeysClient } from "@/components/keys-client";
import { isHubManager } from "@/lib/access";
import { getConfig } from "@/lib/config";
import { getActiveHub, getHubRole, listHubs } from "@/lib/hubs";
import { listApiKeys } from "@/lib/keys";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function KeysPage() {
  const user = await requireUser();
  const hub = await getActiveHub(user.id);
  const canManage = isHubManager(getHubRole(user.id, hub));
  const keys = listApiKeys(hub.id, canManage ? undefined : user.id);
  const hubs = listHubs(user.id).map((item) => ({
    id: item.id,
    name: item.name,
  }));
  const { appUrl } = getConfig();
  return (
    <KeysClient
      keys={keys}
      appUrl={appUrl}
      hubId={hub.id}
      hubName={hub.name}
      hubs={hubs}
      canManage={canManage}
    />
  );
}
