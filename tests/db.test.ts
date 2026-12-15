import { sql } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { getDb, rows, type Db } from "@/db/client";
import * as s from "@/db/schema";
import { unseal } from "@/lib/crypto";

let db: Db;
const count = async (q: ReturnType<typeof sql>) => (await rows<{ n: number }>(db.execute(q)))[0].n;

beforeAll(async () => {
  db = await getDb();
});

describe("données de démonstration", () => {
  it("un seul établissement, ~500 élèves, 22 classes", async () => {
    expect(await count(sql`select count(*)::int n from school`)).toBe(1);
    expect(await count(sql`select count(*)::int n from student`)).toBeGreaterThanOrEqual(480);
    expect(await count(sql`select count(*)::int n from class`)).toBe(22);
  });

  it("chiffre les données de santé", async () => {
    const [h] = await db.select().from(s.healthRecord).limit(1);
    expect(h.detailsEnc.startsWith("v1.")).toBe(true);
    expect(h.detailsEnc).not.toMatch(/Dr /);
    expect(unseal<{ notes: string }>(h.detailsEnc).notes).toMatch(/fictives/);
  });
});

describe("emploi du temps", () => {
  it("couvre toutes les heures d'enseignement du second degré", async () => {
    const missing = await count(sql`
      select count(*)::int n from teaching t join class c on c.id = t.class_id join level l on l.id = c.level_id
      where l.stage in ('college', 'lycee')
        and t.weekly_hours <> (select count(*) from seance x where x.class_id = t.class_id and x.staff_id = t.staff_id and x.subject = t.subject)`);
    expect(missing).toBe(0);
  });

  it("aucun professeur ni classe à deux endroits en même temps", async () => {
    expect(await count(sql`select count(*)::int n from (select staff_id, weekday, starts_at from seance group by 1, 2, 3 having count(*) > 1) x`)).toBe(0);
    expect(await count(sql`select count(*)::int n from (select class_id, weekday, starts_at from seance where takes_roll_call and class_id is not null group by 1, 2, 3 having count(*) > 1) x`)).toBe(0);
  });

  it("aucun élève à deux cours en même temps (classe et groupes de spécialité)", async () => {
    expect(await count(sql`
      select count(*)::int n from (select 1 from (
        select e.student_id, x.weekday, x.starts_at from enrollment e join seance x on x.class_id = e.class_id where e.ends_on is null and x.takes_roll_call
        union all
        select m.student_id, x.weekday, x.starts_at from group_membership m join seance x on x.group_id = m.group_id where m.ends_on is null and x.takes_roll_call
      ) t group by student_id, weekday, starts_at having count(*) > 1) c`)).toBe(0);
  });

  it("couvre les heures des groupes de spécialité", async () => {
    expect(await count(sql`
      select count(*)::int n from teaching t where t.group_id is not null
        and t.weekly_hours <> (select count(*) from seance x where x.group_id = t.group_id and x.staff_id = t.staff_id)`)).toBe(0);
  });

  it("produit un historique d'appels, d'absences et de retards", async () => {
    expect(await count(sql`select count(*)::int n from roll_call`)).toBeGreaterThan(500);
    expect(await count(sql`select count(*)::int n from absence where kind = 'absence'`)).toBeGreaterThan(100);
    expect(await count(sql`select count(*)::int n from absence where kind = 'retard'`)).toBeGreaterThan(20);
    expect(await count(sql`select count(*)::int n from absence where origin = 'parent'`)).toBeGreaterThan(5);
  });
});

describe("journal en insertion seule", () => {
  it("accepte l'ajout, refuse la modification et la suppression", async () => {
    await db.insert(s.auditLog).values({ action: "test", entity: "student" });
    await expect(db.update(s.auditLog).set({ action: "x" })).rejects.toThrow();
    await expect(db.delete(s.auditLog)).rejects.toThrow();
    await expect(db.delete(s.consent)).rejects.toThrow();
  });
});
