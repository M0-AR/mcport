import { randomId } from "./crypto";
import { getDb, type Hub } from "./db";

export function getOrCreateHub(userId: string, name = "Personal"): Hub {
  const db = getDb();
  const existing = db
    .prepare("SELECT * FROM hubs WHERE userId = ?")
    .get(userId) as Hub | undefined;
  if (existing) return existing;

  const hub: Hub = {
    id: randomId(),
    userId,
    name,
    createdAt: Date.now(),
  };
  db.prepare(
    "INSERT INTO hubs (id, userId, name, createdAt) VALUES (@id, @userId, @name, @createdAt)",
  ).run(hub);
  return hub;
}
