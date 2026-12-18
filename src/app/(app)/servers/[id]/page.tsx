import { notFound } from "next/navigation";
import { ServerDetailClient } from "@/components/server-detail-client";
import {
  accessibleServerIds,
  isHubManager,
  listServerAccessUserIds,
} from "@/lib/access";
import { getActiveHub, getHubRole } from "@/lib/hubs";
import { requireUser } from "@/lib/session";
import {
  getServerWithCounts,
  listPrimitivesForServer,
  listToolsForServer,
  serializeServer,
  serializeTool,
} from "@/lib/servers";
import { listMembers } from "@/lib/teams";

export const dynamic = "force-dynamic";

export default async function ServerDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireUser();
  const hub = await getActiveHub(user.id);
  const { id } = await params;
  const allowed = accessibleServerIds(user.id, hub);
  if (allowed !== null && !allowed.has(id)) notFound();
  const row = getServerWithCounts(hub.id, id);
  if (!row) notFound();
  const tools = listToolsForServer(id).map(serializeTool);
  const primitives = listPrimitivesForServer(id);
  const canManage = isHubManager(getHubRole(user.id, hub));
  const granted = new Set(listServerAccessUserIds(id));
  const accessMembers = canManage
    ? listMembers(hub.id)
        .filter((member) => !isHubManager(member.role))
        .map((member) => ({
          userId: member.userId,
          email: member.email,
          name: member.name,
          allowed: granted.has(member.userId),
        }))
    : [];
  return (
    <ServerDetailClient
      server={serializeServer(row)}
      tools={tools}
      primitives={primitives}
      canManage={canManage}
      accessMembers={accessMembers}
    />
  );
}
