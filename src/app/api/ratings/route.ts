import { requireApiSession } from "@/lib/api-auth";
import { jsonError, readJson } from "@/lib/http";
import { saveRating } from "@/lib/ratings";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const { user } = await requireApiSession();
    const body = await readJson(request);
    const summary = saveRating(user.id, body.catalogId, body.rating);
    return Response.json({ summary });
  } catch (error) {
    return jsonError(error);
  }
}
