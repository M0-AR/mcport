import { getDb, type NotificationRow } from "./db";
import { randomId } from "./crypto";

export type NotificationInput = {
  userId: string;
  hubId?: string | null;
  type: string;
  title: string;
  body?: string | null;
  link?: string | null;
};

export function createNotification(input: NotificationInput): void {
  getDb()
    .prepare(
      `INSERT INTO notifications (id, userId, hubId, type, title, body, link, readAt, createdAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?)`,
    )
    .run(
      randomId(),
      input.userId,
      input.hubId ?? null,
      input.type,
      input.title,
      input.body ?? null,
      input.link ?? null,
      Date.now(),
    );
}

export function notifyHubStaff(
  hubId: string,
  excludeUserId: string,
  input: Omit<NotificationInput, "userId" | "hubId">,
): void {
  const rows = getDb()
    .prepare(
      `SELECT userId FROM hub_members
       WHERE hubId = ? AND role IN ('owner', 'admin') AND userId != ?`,
    )
    .all(hubId, excludeUserId) as { userId: string }[];
  for (const row of rows) {
    createNotification({ ...input, userId: row.userId, hubId });
  }
}

export function listNotifications(
  userId: string,
  limit = 100,
): NotificationRow[] {
  return getDb()
    .prepare(
      "SELECT * FROM notifications WHERE userId = ? ORDER BY createdAt DESC LIMIT ?",
    )
    .all(userId, Math.min(Math.max(limit, 1), 200)) as NotificationRow[];
}

export function unreadNotificationCount(userId: string): number {
  const row = getDb()
    .prepare(
      "SELECT COUNT(*) AS count FROM notifications WHERE userId = ? AND readAt IS NULL",
    )
    .get(userId) as { count: number };
  return row.count;
}

export function markNotificationRead(userId: string, id: string): void {
  getDb()
    .prepare("UPDATE notifications SET readAt = ? WHERE id = ? AND userId = ?")
    .run(Date.now(), id, userId);
}

export function markAllNotificationsRead(userId: string): void {
  getDb()
    .prepare("UPDATE notifications SET readAt = ? WHERE userId = ? AND readAt IS NULL")
    .run(Date.now(), userId);
}
