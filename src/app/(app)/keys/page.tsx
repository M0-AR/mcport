import { KeysClient } from "@/components/keys-client";
import { getConfig } from "@/lib/config";
import { getOrCreateHub } from "@/lib/hubs";
import { listApiKeys } from "@/lib/keys";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function KeysPage() {
  const user = await requireUser();
  const hub = getOrCreateHub(user.id);
  const keys = listApiKeys(hub.id);
  const { appUrl } = getConfig();
  return <KeysClient keys={keys} appUrl={appUrl} />;
}
