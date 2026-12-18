import { randomId } from "./crypto";
import { getDb } from "./db";
import { InputError } from "./errors";
import { CATALOG } from "./catalog";

export type RatingSummary = {
  average: number;
  count: number;
  mine: number | null;
};

export function catalogRatings(userId: string): Record<string, RatingSummary> {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT catalogId, AVG(rating) AS average, COUNT(*) AS count
       FROM catalog_ratings GROUP BY catalogId`,
    )
    .all() as { catalogId: string; average: number; count: number }[];
  const mine = db
    .prepare("SELECT catalogId, rating FROM catalog_ratings WHERE userId = ?")
    .all(userId) as { catalogId: string; rating: number }[];
  const mineById = new Map(mine.map((row) => [row.catalogId, row.rating]));
  const out: Record<string, RatingSummary> = {};
  for (const row of rows) {
    out[row.catalogId] = {
      average: row.average,
      count: row.count,
      mine: mineById.get(row.catalogId) ?? null,
    };
  }
  return out;
}

export function saveRating(
  userId: string,
  catalogId: unknown,
  rawRating: unknown,
): RatingSummary {
  const id = typeof catalogId === "string" ? catalogId.trim() : "";
  if (!id) throw new InputError("Catalog id is required");
  if (!CATALOG.some((entry) => entry.id === id)) {
    throw new InputError("Unknown catalog id");
  }
  const rating =
    typeof rawRating === "number" ? Math.round(rawRating) : Number(rawRating);
  if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
    throw new InputError("Rating must be between 1 and 5");
  }
  const db = getDb();
  const now = Date.now();
  const existing = db
    .prepare(
      "SELECT id FROM catalog_ratings WHERE catalogId = ? AND userId = ?",
    )
    .get(id, userId) as { id: string } | undefined;
  if (existing) {
    db.prepare(
      "UPDATE catalog_ratings SET rating = ?, updatedAt = ? WHERE id = ?",
    ).run(rating, now, existing.id);
  } else {
    db.prepare(
      `INSERT INTO catalog_ratings (id, catalogId, userId, rating, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?)`,
    ).run(randomId(), id, userId, rating, now, now);
  }
  const summary = db
    .prepare(
      "SELECT AVG(rating) AS average, COUNT(*) AS count FROM catalog_ratings WHERE catalogId = ?",
    )
    .get(id) as { average: number; count: number };
  return { average: summary.average, count: summary.count, mine: rating };
}

export type CallWindows = { day: number; week: number; month: number };

export function catalogCallCounts(): Record<string, CallWindows> {
  const now = Date.now();
  const month = now - 30 * 24 * 60 * 60 * 1000;
  const rows = getDb()
    .prepare(
      `SELECT s.catalogId AS catalogId, s.url AS url,
        SUM(CASE WHEN l.createdAt >= ? THEN 1 ELSE 0 END) AS day,
        SUM(CASE WHEN l.createdAt >= ? THEN 1 ELSE 0 END) AS week,
        SUM(CASE WHEN l.createdAt >= ? THEN 1 ELSE 0 END) AS month
       FROM logs l
       JOIN servers s ON s.id = l.serverId
       WHERE l.event = 'tool_call' AND l.createdAt >= ?
         AND (s.catalogId IS NOT NULL OR s.url IS NOT NULL)
       GROUP BY s.catalogId, s.url`,
    )
    .all(
      now - 24 * 60 * 60 * 1000,
      now - 7 * 24 * 60 * 60 * 1000,
      now - 30 * 24 * 60 * 60 * 1000,
      month,
    ) as Array<{
      catalogId: string | null;
      url: string | null;
      day: number;
      week: number;
      month: number;
    }>;
  const out: Record<string, CallWindows> = {};
  for (const row of rows) {
    const key = row.catalogId || row.url;
    if (!key) continue;
    const current = out[key] ?? { day: 0, week: 0, month: 0 };
    out[key] = {
      day: current.day + row.day,
      week: current.week + row.week,
      month: current.month + row.month,
    };
  }
  return out;
}
