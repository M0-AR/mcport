import { requireApiSession } from "@/lib/api-auth";
import { jsonError, readJson } from "@/lib/http";
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  unreadNotificationCount,
} from "@/lib/notifications";

export const runtime = "nodejs";

export async function GET() {
  try {
    const { user } = await requireApiSession();
    return Response.json({
      notifications: listNotifications(user.id),
      unreadCount: unreadNotificationCount(user.id),
    });
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const { user } = await requireApiSession();
    const body = await readJson(request);
    if (body.all === true) markAllNotificationsRead(user.id);
    else if (typeof body.id === "string") {
      markNotificationRead(user.id, body.id);
    }
    return Response.json({
      ok: true,
      unreadCount: unreadNotificationCount(user.id),
    });
  } catch (error) {
    return jsonError(error);
  }
}
