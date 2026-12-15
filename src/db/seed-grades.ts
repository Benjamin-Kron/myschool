/**
 * Données de démonstration : évaluations et notes du second degré (1er trimestre complet,
 * 2e trimestre jusqu'au jour de classe courant) et appréciations du 1er trimestre.
 */
import { addDays, isSchoolDay, lastSchoolDay, today } from "../lib/calendar";
import type { Db } from "./client";
import * as s from "./schema";

type Rng = {
  next: () => number;
  int: (min: number, max: number) => number;
  pick: <T>(arr: readonly T[]) => T;
  chance: (p: number) => boolean;
  uuid: () => string;
};

export type GradesInput = {
  periods: { id: string; code: string; startsOn: string; endsOn: string }[];
  secondaryClassIds: Set<string>;
  teachings: { id: string; classId: string | null; groupId: string | null; staffId: string; subject: string; weeklyHours: number }[];
  enrollments: { studentId: string; classId: string }[];
  groupMembers: { studentId: string; groupId: string }[];
};

async function insertMany(db: Db, table: Parameters<Db["insert"]>[0], rows: Record<string, unknown>[]) {
  for (let i = 0; i < rows.length; i += 500) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await db.insert(table).values(rows.slice(i, i + 500) as any);
  }
}

const KINDS = [
  { kind: "contrôle", title: "Contrôle", outOf: 20, coefficient: 2 },
  { kind: "contrôle", title: "Contrôle", outOf: 20, coefficient: 2 },
  { kind: "interrogation", title: "Interrogation", outOf: 10, coefficient: 1 },
  { kind: "devoir maison", title: "Devoir maison", outOf: 20, coefficient: 1 },
  { kind: "oral", title: "Exposé oral", outOf: 20, coefficient: 1 },
] as const;

const APPRECIATIONS: [number, string[]][] = [
  [16, ["Excellent trimestre, travail rigoureux et participation de grande qualité.", "Très bons résultats, un élève moteur pour la classe. Félicitations.", "Travail remarquable et régulier. Continuez ainsi."]],
  [13, ["Bon trimestre, travail sérieux. Il faut maintenant viser plus d'approfondissement.", "Bons résultats, participation active. Poursuivez vos efforts.", "Ensemble satisfaisant et régulier."]],
  [10, ["Trimestre correct, mais le travail personnel doit être plus régulier.", "Résultats moyens : des bases à consolider, l'investissement est réel.", "Des progrès possibles avec davantage de rigueur à l'écrit."]],
  [8, ["Résultats fragiles. Il faut reprendre les notions de base et poser des questions.", "Trimestre en demi-teinte : le travail doit devenir plus régulier."]],
  [0, ["Trimestre difficile. Un travail sérieux et un suivi régulier s'imposent.", "Résultats insuffisants ; l'attitude en classe doit changer pour progresser."]],
];

/** Loi normale approchée (Box–Muller). */
const gauss = (r: Rng, mean: number, sd: number) => mean + sd * Math.sqrt(-2 * Math.log(1 - r.next())) * Math.cos(2 * Math.PI * r.next());

export async function seedGrades(db: Db, r: Rng, input: GradesInput) {
  const refDay = lastSchoolDay(today());
  const members = new Map<string, string[]>();
  for (const e of input.enrollments) members.set(e.classId, [...(members.get(e.classId) ?? []), e.studentId]);
  for (const m of input.groupMembers) members.set(m.groupId, [...(members.get(m.groupId) ?? []), m.studentId]);

  const ability = new Map<string, number>();
  const affinity = new Map<string, number>();
  const level = (sid: string, subject: string) => {
    if (!ability.has(sid)) ability.set(sid, gauss(r, 12.5, 2.8));
    const k = `${sid}|${subject}`;
    if (!affinity.has(k)) affinity.set(k, gauss(r, 0, 1.6));
    return ability.get(sid)! + affinity.get(k)!;
  };

  const schoolDays = (from: string, to: string) => {
    const out: string[] = [];
    for (let d = from; d <= to; d = addDays(d, 1)) if (isSchoolDay(d)) out.push(d);
    return out;
  };

  const evaluations: Record<string, unknown>[] = [];
  const results: Record<string, unknown>[] = [];
  const appreciations: Record<string, unknown>[] = [];
  const t1 = input.periods.find((p) => p.code === "T1")!;

  for (const t of input.teachings) {
    if (t.classId && !input.secondaryClassIds.has(t.classId)) continue;
    const who = members.get((t.classId ?? t.groupId)!) ?? [];
    if (!who.length) continue;

    for (const p of input.periods) {
      if (p.startsOn > refDay) continue;
      const last = p.endsOn < refDay ? p.endsOn : refDay;
      const days = schoolDays(addDays(p.startsOn, 7), last);
      if (days.length < 3) continue;
      const n = Math.max(1, Math.round((days.length / 60) * (t.subject === "EPS" ? 2 : t.weeklyHours >= 3 ? 4 : 3)));
      const picked = Array.from(new Set(Array.from({ length: n }, () => r.pick(days)))).sort();
      picked.forEach((day, i) => {
        const k = t.subject === "EPS" ? { kind: "pratique", title: "Évaluation pratique", outOf: 20, coefficient: 1 } : r.pick(KINDS);
        const evId = r.uuid();
        evaluations.push({ id: evId, teachingId: t.id, day, title: `${k.title} n°${i + 1}`, kind: k.kind, outOf: k.outOf, coefficient: k.coefficient, createdBy: t.staffId });
        for (const sid of who) {
          const roll = r.next();
          let status: (typeof s.resultStatusEnum.enumValues)[number] = "note";
          if (t.subject === "EPS" && roll < 0.03) status = "dispense";
          else if (roll < 0.03) status = "absent";
          else if (k.kind === "devoir maison" && roll < 0.045) status = "non_rendu";
          const v20 = Math.min(20, Math.max(2, gauss(r, level(sid, t.subject), 2.2)));
          const value = status === "note" ? Math.round(((v20 * k.outOf) / 20) * 2) / 2 : null;
          results.push({ id: r.uuid(), evaluationId: evId, studentId: sid, value, status, updatedAt: new Date(`${day}T16:00:00Z`), updatedBy: t.staffId });
        }
      });
    }

    // Appréciations du 1er trimestre (rédigées par les professeurs avant le conseil de classe).
    for (const sid of who) {
      const avg = level(sid, t.subject);
      const band = APPRECIATIONS.find(([min]) => avg >= min)![1];
      appreciations.push({ id: r.uuid(), studentId: sid, periodId: t1.id, subject: t.subject, text: r.pick(band), updatedBy: t.staffId, updatedAt: new Date("2026-12-04T17:00:00Z") });
    }
  }

  await insertMany(db, s.evaluation, evaluations);
  await insertMany(db, s.result, results);
  await insertMany(db, s.appreciation, appreciations);
}
