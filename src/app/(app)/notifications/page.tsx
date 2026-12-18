import { NotificationsClient } from "@/components/notifications-client";
import { requireUser } from "@/lib/session";
import { listNotifications, unreadNotificationCount } from "@/lib/notifications";

export const dynamic = "force-dynamic";

export default async function NotificationsPage() {
  const user = await requireUser();
  return (
    <NotificationsClient
      notifications={listNotifications(user.id)}
      unreadCount={unreadNotificationCount(user.id)}
    />
  );
}
