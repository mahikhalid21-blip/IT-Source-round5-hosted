import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "@shared/schema";
import { requestDatabase } from "./databaseContext";

const { Pool } = pg;

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?",
  );
}

// Existing timestamp-without-time-zone columns are treated as UTC instants.
// Force DB defaults and raw node-postgres reads to use the same convention.
// Do not reinterpret/migrate existing records without checking their provenance.
pg.types.setTypeParser(1114, (value: string) => new Date(value.replace(" ", "T") + "Z"));
export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  options: "-c timezone=UTC",
  max: 3,
  idleTimeoutMillis: 10000,
  connectionTimeoutMillis: 30000,
});
pool.on("error", () => console.error("Idle database connection closed"));
export const rawDb = drizzle(pool, { schema });
export const db: typeof rawDb = new Proxy(rawDb, {
  get(target, property) {
    const selected = requestDatabase.getStore() || target;
    const value = Reflect.get(selected, property);
    return typeof value === "function" ? value.bind(selected) : value;
  },
});
