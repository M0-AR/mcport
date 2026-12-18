import { CatalogClient } from "@/components/catalog-client";
import { CATALOG } from "@/lib/catalog";
import { getActiveHub } from "@/lib/hubs";
import {
  countCatalogInstalls,
  installedCatalogIds,
  listServersWithCounts,
} from "@/lib/servers";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function CatalogPage() {
  const user = await requireUser();
  const hub = await getActiveHub(user.id);
  const installed = installedCatalogIds(
    listServersWithCounts(hub.id),
    CATALOG,
  );
  return (
    <CatalogClient
      entries={CATALOG}
      installed={installed}
      installs={countCatalogInstalls(CATALOG)}
    />
  );
}
