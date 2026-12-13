/** Charge les données fictives de démonstration dans DATABASE_URL (base vide uniquement). */
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "../src/db/schema.ts";
import { seedDemo } from "../src/db/seed.ts";
import type { Db } from "../src/db/client.ts";

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL manquante");
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const db = drizzle(pool, { schema }) as unknown as Db;
const { rows } = await db.execute(sql`select count(*)::int as n from school`);
if ((rows[0] as { n: number }).n > 0) throw new Error("La base contient déjà des établissements : seed annulé.");
await seedDemo(db);
await pool.end();
console.log("Données de démonstration chargées.");
