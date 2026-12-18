import { PublicFooter } from "@/components/public-footer";
import { PublicHeader } from "@/components/public-header";
import { SearchClient } from "@/components/search-client";
import { CATALOG } from "@/lib/catalog";
import { getConfig } from "@/lib/config";
import { getActiveHub } from "@/lib/hubs";
import { catalogCallCounts, catalogRatings } from "@/lib/ratings";
import {
  countCatalogInstalls,
  installedCatalogIds,
  listServersWithCounts,
} from "@/lib/servers";
import { getSessionUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function SearchPage() {
  const user = await getSessionUser();
  const { appUrl } = getConfig();
  let installed: Record<string, string> = {};
  if (user) {
    const hub = await getActiveHub(user.id);
    installed = installedCatalogIds(listServersWithCounts(hub.id), CATALOG);
  }
  return (
    <div className="flex min-h-screen flex-1 flex-col">
      <PublicHeader signedIn={Boolean(user)} />
      <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-10 md:px-8">
        <SearchClient
          entries={CATALOG}
          installed={installed}
          installs={countCatalogInstalls(CATALOG)}
          ratings={catalogRatings(user?.id ?? "")}
          calls={catalogCallCounts()}
          signedIn={Boolean(user)}
          appUrl={appUrl}
        />
      </main>
      <PublicFooter />
    </div>
  );
}
