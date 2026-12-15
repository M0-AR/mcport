import { notFound } from "next/navigation";
import { ServerDetailClient } from "@/components/server-detail-client";
import { getOrCreateHub } from "@/lib/hubs";
import { requireUser } from "@/lib/session";
import {
  getServerWithCounts,
  listToolsForServer,
  serializeServer,
  serializeTool,
} from "@/lib/servers";

export const dynamic = "force-dynamic";

export default async function ServerDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireUser();
  const hub = getOrCreateHub(user.id);
  const { id } = await params;
  const row = getServerWithCounts(hub.id, id);
  if (!row) notFound();
  const tools = listToolsForServer(id).map(serializeTool);
  return <ServerDetailClient server={serializeServer(row)} tools={tools} />;
}
