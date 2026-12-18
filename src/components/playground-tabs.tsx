"use client";

import { useState } from "react";
import {
  ChatPlayground,
  type PlaygroundServer,
} from "@/components/chat-playground";
import type { PlaygroundTool } from "@/lib/types";

export function PlaygroundTabs({
  tools,
  providers,
}: {
  tools: PlaygroundTool[];
  providers: string[];
}) {
  const servers: PlaygroundServer[] = [];
  const seen = new Set<string>();
  for (const tool of tools) {
    if (seen.has(tool.serverId)) continue;
    seen.add(tool.serverId);
    servers.push({
      id: tool.serverId,
      name: tool.serverName,
      slug: tool.serverSlug,
      enabled: tool.serverEnabled,
      toolCount: tools.filter(
        (item) => item.serverId === tool.serverId && item.enabled,
      ).length,
    });
  }
  const [selectedServerIds, setSelectedServerIds] = useState<string[]>(() =>
    servers.filter((server) => server.enabled).map((server) => server.id),
  );

  function toggleServer(id: string) {
    setSelectedServerIds((current) =>
      current.includes(id)
        ? current.filter((value) => value !== id)
        : [...current, id],
    );
  }

  return (
    <ChatPlayground
      tools={tools}
      providers={providers}
      servers={servers}
      selectedServerIds={selectedServerIds}
      onToggleServer={toggleServer}
      onSelectAll={() =>
        setSelectedServerIds(
          servers
            .filter((server) => server.enabled)
            .map((server) => server.id),
        )
      }
      onClearServers={() => setSelectedServerIds([])}
    />
  );
}
