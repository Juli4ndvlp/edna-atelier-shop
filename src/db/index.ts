import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { normalizeDatabaseUrl } from "@/lib/db-connection-string";

const databaseUrl = process.env.DATABASE_URL?.trim();

const globalForDb = globalThis as typeof globalThis & {
  __arenaNextJsPostgresqlPool?: Pool;
  __arenaNextJsPostgresqlDb?: NodePgDatabase;
};

export const isDatabaseConfigured = Boolean(databaseUrl);

function initDb(): NodePgDatabase | null {
  if (!databaseUrl) return null;

  if (globalForDb.__arenaNextJsPostgresqlDb) {
    return globalForDb.__arenaNextJsPostgresqlDb;
  }

  const pool =
    globalForDb.__arenaNextJsPostgresqlPool ??
    new Pool({
      connectionString: normalizeDatabaseUrl(databaseUrl),
      connectionTimeoutMillis: 4000,
      max: 5,
    });

  const instance = drizzle(pool);

  globalForDb.__arenaNextJsPostgresqlPool = pool;
  globalForDb.__arenaNextJsPostgresqlDb = instance;

  return instance;
}

export const db = initDb();
