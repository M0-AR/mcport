import { PlaygroundClient } from "@/components/playground-client";
import {
  exposedToolName,
  listToolBindings,
  toolInputSchema,
} from "@/lib/gateway";
import { getOrCreateHub } from "@/lib/hubs";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function PlaygroundPage() {
  const user = await requireUser();
  const hub = getOrCreateHub(user.id);
  const tools = listToolBindings(hub.id).map(({ tool, server }) => ({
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
  return <PlaygroundClient tools={tools} />;
}
