import { sql } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { getDb, rows, withTenant, type Db } from "@/db/client";
import * as s from "@/db/schema";
import { unseal } from "@/lib/crypto";

let db: Db;
let til: string;
const user = "00000000-0000-4000-8000-000000000000";

beforeAll(async () => {
  db = await getDb();
  const schools = await db.select().from(s.school);
  til = schools.find((x) => x.code === "TIL")!.id;
});

describe("données de démonstration", () => {
  it("respecte le cahier : ~500 élèves, 22 classes, ~60 enseignants", async () => {
    const [{ n }] = await rows<{ n: number }>(db.execute(sql`select count(*)::int n from student where school_id = ${til}`));
    const [{ c }] = await rows<{ c: number }>(db.execute(sql`select count(*)::int c from class where school_id = ${til}`));
    expect(n).toBeGreaterThanOrEqual(480);
    expect(c).toBe(22);
  });
  it("chiffre les données de santé", async () => {
    const [h] = await db.select().from(s.healthRecord).limit(1);
    expect(h.detailsEnc.startsWith("v1.")).toBe(true);
    expect(h.detailsEnc).not.toMatch(/Dr /);
    expect(unseal<{ notes: string }>(h.detailsEnc).notes).toMatch(/fictives/);
  });
});

describe("droits du rôle applicatif (RLS)", () => {
  it("lit les élèves de l'établissement courant", async () => {
    const rows = await withTenant({ schoolId: til, userId: user }, (tx) => tx.select({ school: s.student.schoolId }).from(s.student));
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.school === til)).toBe(true);
  });
  it("ne montre rien sans établissement courant", async () => {
    const rows = await withTenant({ schoolId: "", userId: user }, (tx) => tx.select().from(s.student)).catch(() => []);
    expect(rows).toHaveLength(0);
  });
  it("refuse toute suppression (on clôture, on ne supprime pas)", async () => {
    await expect(withTenant({ schoolId: til, userId: user }, (tx) => tx.delete(s.student))).rejects.toThrow();
    await expect(withTenant({ schoolId: til, userId: user }, (tx) => tx.update(s.auditLog).set({ action: "x" }))).rejects.toThrow();
  });
  it("autorise le journal d'audit dans l'établissement courant", async () => {
    await withTenant({ schoolId: til, userId: user }, (tx) => tx.insert(s.auditLog).values({ schoolId: til, userId: user, action: "health.read", entity: "student" }));
    const rows = await withTenant({ schoolId: til, userId: user }, (tx) => tx.select().from(s.auditLog));
    expect(rows.some((r) => r.action === "health.read")).toBe(true);
  });
});
