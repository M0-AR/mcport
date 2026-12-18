import { getSessionUser } from "@/lib/session";
import { acceptInvite } from "@/lib/teams";
import { jsonError, readJson } from "@/lib/http";
import { UnauthorizedError } from "@/lib/errors";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) throw new UnauthorizedError("Sign in to accept this invite");
    const body = await readJson(request);
    const token = typeof body.token === "string" ? body.token : "";
    const result = acceptInvite(user, token);
    return Response.json({ ok: true, hubId: result.hubId });
  } catch (error) {
    return jsonError(error);
  }
}
