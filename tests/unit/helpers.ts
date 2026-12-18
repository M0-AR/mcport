import { getDb, type Hub } from "@/lib/db";
import { createHub } from "@/lib/hubs";

let counter = 0;

export function createUser(
  id?: string,
  email?: string,
  name?: string,
): { id: string; email: string; name: string } {
  counter += 1;
  const userId = id ?? `user-${counter}`;
  const userEmail = email ?? `${userId}@test.local`;
  const userName = name ?? `User ${counter}`;
  const db = getDb();
  db.exec(`CREATE TABLE IF NOT EXISTS "user" (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    emailVerified INTEGER NOT NULL DEFAULT 0,
    image TEXT,
    createdAt INTEGER NOT NULL,
    updatedAt INTEGER NOT NULL
  )`);
  db.prepare(
    `INSERT INTO "user" (id, name, email, emailVerified, image, createdAt, updatedAt)
     VALUES (?, ?, ?, 0, NULL, ?, ?)`,
  ).run(userId, userName, userEmail, Date.now(), Date.now());
  return { id: userId, email: userEmail, name: userName };
}

export function createTestHub(userId?: string, name = "Test Hub"): Hub {
  counter += 1;
  const owner = userId ?? createUser().id;
  return createHub(owner, `${name} ${counter}`);
}

export function addMember(
  hub: Hub,
  userId: string,
  role: "owner" | "admin" | "member" = "member",
): void {
  getDb()
    .prepare(
      `INSERT INTO hub_members (id, hubId, userId, role, createdAt)
       VALUES (?, ?, ?, ?, ?)`,
    )
    .run(`member-${counter++}-${Date.now()}`, hub.id, userId, role, Date.now());
}
