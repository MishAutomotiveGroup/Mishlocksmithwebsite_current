import "server-only";

import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { keyProfiles } from "@/db/schema";

export async function resolveKeyProfile(name: string) {
  const cleaned = name.trim();
  const db = getDb();
  const existing = await db.query.keyProfiles.findFirst({
    where: eq(keyProfiles.name, cleaned),
  });
  if (existing) return existing.id;

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  await db.insert(keyProfiles).values({ id, name: cleaned, createdAt: now, updatedAt: now }).onConflictDoNothing();
  const resolved = await db.query.keyProfiles.findFirst({ where: eq(keyProfiles.name, cleaned) });
  return resolved?.id ?? id;
}
