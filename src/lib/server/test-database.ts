import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import type { Rpc } from "@/lib/server/sql-store";

const MIGRATIONS = "supabase/migrations";

/** For tests only: a real PostgreSQL with the real migrations, called the way Supabase calls it. */
export async function testDatabase() {
  const db = new PGlite();
  await db.exec("create role anon; create role authenticated; create role service_role bypassrls;");
  for (const file of readdirSync(MIGRATIONS).sort()) await db.exec(readFileSync(`${MIGRATIONS}/${file}`, "utf8"));

  const rpc: Rpc = async (name, args) => {
    const keys = Object.keys(args);
    const values = keys.map((k) => {
      const value = args[k];
      return value !== null && typeof value === "object" && !Array.isArray(value) ? JSON.stringify(value) : value;
    });
    return db.transaction(async (tx) => {
      await tx.exec("set local role service_role");
      const { rows } = await tx.query<{ out: unknown }>(`select ${name}(${keys.map((k, i) => `${k} => $${i + 1}`).join(", ")}) as out`, values);
      return rows[0].out;
    });
  };
  const clear = () => db.exec(`do $$
    declare tables text;
    begin
      select string_agg(format('public.%I', tablename), ',') into tables
      from pg_tables where schemaname = 'public' and starts_with(tablename, 'agent_');
      execute 'truncate ' || tables;
    end $$`);
  return { db, rpc, clear };
}
