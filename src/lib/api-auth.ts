import { UnauthorizedError } from "./errors";
import { getActiveHub } from "./hubs";
import type { Hub } from "./db";
import { getSessionUser, type SessionUser } from "./session";

export async function requireApiSession(): Promise<{
  user: SessionUser;
  hub: Hub;
}> {
  const user = await getSessionUser();
  if (!user) throw new UnauthorizedError("Authentication required");
  return { user, hub: await getActiveHub(user.id) };
}
