import { PlaygroundTabs } from "@/components/playground-tabs";
import { accessibleServerIds } from "@/lib/access";
import {
  exposedToolName,
  listToolBindings,
  toolInputSchema,
} from "@/lib/gateway";
import { getActiveHub } from "@/lib/hubs";
import { listProviderKeys } from "@/lib/providers";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function PlaygroundPage() {
  const user = await requireUser();
  const hub = await getActiveHub(user.id);
  const allowed = accessibleServerIds(user.id, hub);
  const tools = listToolBindings(hub.id)
    .filter(({ server }) => allowed === null || allowed.has(server.id))
    .map(({ tool, server }) => ({
    id: tool.id,
    name: tool.name,
    exposedName: exposedToolName(server.slug, tool.name),
    description: tool.description,
    inputSchema: toolInputSchema(tool),
    enabled: Boolean(tool.enabled),
    changed: Boolean(tool.changed),
    serverId: server.id,
    serverName: server.name,
    serverSlug: server.slug,
    serverEnabled: Boolean(server.enabled),
  }));
  const providers = listProviderKeys(hub.id).map((key) => key.provider);
  return <PlaygroundTabs tools={tools} providers={providers} />;
}
