import "server-only";
import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "./schema";
import { supabaseCa } from "./supabase-ca";

const globalDb = globalThis as typeof globalThis & { mishPool?: Pool };
export function getDb() {
  if (!globalDb.mishPool) {
    if (!process.env.DATABASE_URL) throw new Error("Website database is not configured.");
    const url = new URL(process.env.DATABASE_URL);
    if (!url.hostname.endsWith(".pooler.supabase.com")) throw new Error("Unexpected database host.");
    // Vercel functions share the transaction pool instead of holding database sessions open.
    const port = Number(url.port || 5432);
    globalDb.mishPool = new Pool({
      host: url.hostname,
      port: process.env.VERCEL === "1" && port === 5432 ? 6543 : port,
      user: decodeURIComponent(url.username),
      password: decodeURIComponent(url.password),
      database: url.pathname.slice(1),
      ssl: { ca: supabaseCa, rejectUnauthorized: true },
      max: 3,
      idleTimeoutMillis: 20_000,
      connectionTimeoutMillis: 10_000,
      statement_timeout: 30_000,
    });
  }
  return drizzle(globalDb.mishPool, { schema });
}
