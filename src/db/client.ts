/**
 * Accès base de données.
 * - DATABASE_URL défini : PostgreSQL (Neon, Supabase… région Francfort).
 * - Sinon, en développement ou si MYSCHOOL_DEMO=1 : PGlite en mémoire, migré et
 *   rempli avec les données fictives au démarrage (déterministe d'une instance à l'autre).
 */
import path from "node:path";
import { sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

const g = globalThis as unknown as { __myschoolDb?: Promise<Db> };

export const migrationsFolder = path.join(process.cwd(), "drizzle");

export function isDemo(): boolean {
  return process.env.MYSCHOOL_DEMO === "1" || (!process.env.DATABASE_URL && process.env.NODE_ENV !== "production");
}

export function usesInMemoryDb(): boolean {
  return !process.env.DATABASE_URL;
}

async function connect(): Promise<Db> {
  if (process.env.DATABASE_URL) {
    const { Pool } = await import("pg");
    const { drizzle } = await import("drizzle-orm/node-postgres");
    const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 5 });
    return drizzle(pool, { schema }) as unknown as Db;
  }
  if (!isDemo()) {
    throw new Error("DATABASE_URL manquante (ou MYSCHOOL_DEMO=1 pour la démonstration en mémoire).");
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const { seedDemo } = await import("./seed");
  const client = new PGlite();
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder });
  await seedDemo(db as unknown as Db);
  return db as unknown as Db;
}

export function getDb(): Promise<Db> {
  g.__myschoolDb ??= connect().catch((e) => {
    g.__myschoolDb = undefined;
    throw e;
  });
  return g.__myschoolDb;
}

/** Lignes d'une requête SQL brute (même forme pour pg et PGlite). */
export async function rows<T>(q: PromiseLike<unknown>): Promise<T[]> {
  return ((await q) as { rows: T[] }).rows;
}

export type TenantContext = { schoolId: string; userId: string };

/**
 * Transaction métier : rôle applicatif soumis à la RLS + établissement et utilisateur courants.
 * Toute lecture ou écriture de données d'un établissement passe par ici.
 */
export async function withTenant<T>(ctx: TenantContext, fn: (tx: Tx) => Promise<T>): Promise<T> {
  const db = await getDb();
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`select set_config('app.school_id', ${ctx.schoolId}, true), set_config('app.user_id', ${ctx.userId}, true)`,
    );
    await tx.execute(sql`set local role myschool_app`);
    return fn(tx);
  });
}
