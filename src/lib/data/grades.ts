import "server-only";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import * as s from "@/db/schema";
import { rows, transaction } from "@/db/client";
import { absenceGroups } from "@/lib/data/attendance";
import { today } from "@/lib/calendar";
import { weightedAverage } from "@/lib/rules/grades";

export const RESULT_STATUS_LABEL: Record<(typeof s.resultStatusEnum.enumValues)[number], string> = {
  note: "Noté",
  absent: "Absent",
  dispense: "Dispensé",
  non_rendu: "Non rendu",
  non_evalue: "Non évalué",
};

export const COUNCIL_OPINIONS = ["Félicitations", "Compliments", "Encouragements", "Mise en garde (travail)", "Mise en garde (comportement)"];

/** Ordre des matières sur le bulletin ; les autres suivent par ordre alphabétique. */
const SUBJECT_ORDER = [
  "Français", "Philosophie", "Mathématiques", "Histoire-géographie", "Anglais", "Bulgare", "Espagnol", "Allemand",
  "SVT", "Physique-chimie", "Enseignement scientifique", "SES", "Technologie", "Arts plastiques", "Éducation musicale", "EPS",
  "Théorie de la connaissance", "HGGSP", "LLCER Anglais",
];
const subjectRank = (x: string) => {
  const i = SUBJECT_ORDER.indexOf(x);
  return i < 0 ? 100 : i;
};

export type Period = typeof s.period.$inferSelect;

export async function listPeriods(): Promise<Period[]> {
  return transaction((tx) =>
    tx
      .select({ period: s.period })
      .from(s.period)
      .innerJoin(s.schoolYear, and(eq(s.schoolYear.id, s.period.yearId), eq(s.schoolYear.isCurrent, true)))
      .orderBy(asc(s.period.startsOn))
      .then((r) => r.map((x) => x.period)),
  );
}

/** Période demandée (code T1…), sinon celle en cours, sinon la dernière commencée. */
export function pickPeriod(periods: Period[], code: unknown): Period | null {
  const t = today();
  return (
    periods.find((p) => p.code === code) ??
    periods.find((p) => p.startsOn <= t && p.endsOn >= t) ??
    [...periods].reverse().find((p) => p.startsOn <= t) ??
    periods[0] ??
    null
  );
}

type EvalRow = {
  evaluation_id: string; teaching_id: string; subject: string; teaching_coef: number; teacher: string; day: string; title: string; kind: string;
  out_of: number; coefficient: number; result_id: string | null; value: number | null; status: (typeof s.resultStatusEnum.enumValues)[number] | null; comment: string | null;
};

export type SubjectGrades = {
  subject: string;
  teacher: string;
  coefficient: number;
  evaluations: {
    evaluationId: string; resultId: string | null; day: string; title: string; kind: string; outOf: number; coefficient: number;
    value: number | null; status: (typeof s.resultStatusEnum.enumValues)[number] | null; comment: string | null;
  }[];
  average: number | null;
  classAverage: number | null;
  min: number | null;
  max: number | null;
};

/**
 * Notes d'un élève sur une période, par matière : les évaluations des enseignements qu'il suivait
 * à leur date (sa classe, ses groupes), notées ou non, et celles où il a une note.
 * Moyenne de classe, minimum et maximum : sur les élèves évalués dans les mêmes enseignements.
 */
export async function studentGrades(studentId: string, period: Period): Promise<{ subjects: SubjectGrades[]; general: number | null }> {
  return transaction(async (tx) => {
    const list = await rows<EvalRow>(
      tx.execute(sql`
        select ev.id as evaluation_id, t.id as teaching_id, t.subject, t.coefficient::int as teaching_coef,
               st.first_name || ' ' || st.last_name as teacher, ev.day::text as day, ev.title, ev.kind, ev.out_of::int as out_of, ev.coefficient,
               r.id as result_id, r.value, r.status::text as status, r.comment
        from evaluation ev
        join teaching t on t.id = ev.teaching_id
        join staff st on st.id = t.staff_id
        left join result r on r.evaluation_id = ev.id and r.student_id = ${studentId}
        where ev.day between ${period.startsOn} and ${period.endsOn}
          and (
            r.id is not null
            or t.class_id in (select e.class_id from enrollment e where e.student_id = ${studentId}
                              and e.starts_on <= ev.day and (e.ends_on is null or e.ends_on > ev.day))
            or t.group_id in (select gm.group_id from group_membership gm where gm.student_id = ${studentId}
                              and gm.starts_on <= ev.day and (gm.ends_on is null or gm.ends_on > ev.day))
          )
        order by ev.day, ev.title`),
    );
    if (!list.length) return { subjects: [], general: null };

    // Statistiques de classe : toutes les notes des mêmes enseignements sur la période.
    const teachingIds = Array.from(new Set(list.map((x) => x.teaching_id)));
    const all = await tx
      .select({ teachingId: s.evaluation.teachingId, studentId: s.result.studentId, value: s.result.value, status: s.result.status, outOf: s.evaluation.outOf, coefficient: s.evaluation.coefficient })
      .from(s.result)
      .innerJoin(s.evaluation, eq(s.evaluation.id, s.result.evaluationId))
      .where(and(inArray(s.evaluation.teachingId, teachingIds), sql`${s.evaluation.day} between ${period.startsOn} and ${period.endsOn}`));

    const bySubject = new Map<string, EvalRow[]>();
    for (const x of list) bySubject.set(x.subject, [...(bySubject.get(x.subject) ?? []), x]);

    const subjects: SubjectGrades[] = [];
    for (const [subject, evs] of bySubject) {
      const tIds = new Set(evs.map((x) => x.teaching_id));
      const perStudent = new Map<string, { value: number | null; outOf: number; coefficient: number; status: SubjectGrades["evaluations"][number]["status"] & string }[]>();
      for (const r of all) {
        if (!tIds.has(r.teachingId)) continue;
        perStudent.set(r.studentId, [...(perStudent.get(r.studentId) ?? []), { value: r.value, outOf: r.outOf, coefficient: r.coefficient, status: r.status }]);
      }
      const avgs = Array.from(perStudent.values()).map((l) => weightedAverage(l)).filter((x): x is number => x !== null);
      const average = weightedAverage(evs.filter((x) => x.status).map((x) => ({ value: x.value, outOf: x.out_of, coefficient: x.coefficient, status: x.status! })));
      const last = evs[evs.length - 1];
      subjects.push({
        subject,
        teacher: Array.from(new Set(evs.map((x) => x.teacher))).join(", "),
        coefficient: last.teaching_coef,
        evaluations: evs.map((x) => ({
          evaluationId: x.evaluation_id, resultId: x.result_id, day: x.day, title: x.title, kind: x.kind, outOf: x.out_of, coefficient: x.coefficient,
          value: x.value, status: x.status, comment: x.comment,
        })),
        average,
        classAverage: avgs.length ? round2(avgs.reduce((a, b) => a + b, 0) / avgs.length) : null,
        min: avgs.length ? Math.min(...avgs) : null,
        max: avgs.length ? Math.max(...avgs) : null,
      });
    }
    subjects.sort((a, b) => subjectRank(a.subject) - subjectRank(b.subject) || a.subject.localeCompare(b.subject));
    return { subjects, general: generalAverage(subjects) };
  });
}

const round2 = (x: number) => Math.round(x * 100) / 100;

/** Moyenne générale : moyennes de matières pondérées par le coefficient de l'enseignement. */
function generalAverage(subjects: { average: number | null; coefficient: number }[]) {
  return weightedAverage(subjects.filter((x) => x.average !== null).map((x) => ({ value: x.average, outOf: 20, coefficient: x.coefficient, status: "note" as const })));
}

/* ------------------------------------------------------------------ */
/* Bulletins                                                           */
/* ------------------------------------------------------------------ */

export type BulletinData = {
  className: string | null;
  lines: { subject: string; teacher: string; coefficient: number; average: number | null; classAverage: number | null; min: number | null; max: number | null; appreciation: string }[];
  general: number | null;
  absences: { halfDays: number; unjustified: number; retards: number };
  councilOpinion: string | null;
  comment: string | null;
};

/** Bulletin calculé en direct à partir des notes, appréciations et absences de la période. */
export async function computeBulletin(studentId: string, period: Period, card?: { councilOpinion: string | null; comment: string | null } | null): Promise<BulletinData> {
  const { subjects, general } = await studentGrades(studentId, period);
  const [appr, cls] = await transaction(async (tx) => [
    await tx.select({ subject: s.appreciation.subject, text: s.appreciation.text }).from(s.appreciation).where(and(eq(s.appreciation.studentId, studentId), eq(s.appreciation.periodId, period.id))),
    await rows<{ name: string }>(
      tx.execute(sql`select c.name from enrollment e join class c on c.id = e.class_id where e.student_id = ${studentId}
        and e.starts_on <= ${period.endsOn} and (e.ends_on is null or e.ends_on > ${period.startsOn}) order by e.starts_on`),
    ),
  ] as const);
  const to = period.endsOn < today() ? period.endsOn : today();
  const groups = await absenceGroups({ from: period.startsOn, to, studentId });
  const half = (g: (typeof groups)[number]) => (g.from < "12:00" && g.to > "13:00" ? 2 : 1);
  return {
    className: cls.map((c) => c.name).join(" puis ") || null,
    lines: subjects.map((x) => ({
      subject: x.subject, teacher: x.teacher, coefficient: x.coefficient, average: x.average, classAverage: x.classAverage, min: x.min, max: x.max,
      appreciation: appr.find((a) => a.subject === x.subject)?.text ?? "",
    })),
    general,
    absences: {
      halfDays: groups.filter((g) => g.kind === "absence").reduce((n, g) => n + half(g), 0),
      unjustified: groups.filter((g) => g.kind === "absence" && (g.status === "non_justifiee" || g.status === "refusee")).reduce((n, g) => n + half(g), 0),
      retards: groups.filter((g) => g.kind === "retard").length,
    },
    councilOpinion: card?.councilOpinion ?? null,
    comment: card?.comment ?? null,
  };
}

export type ReportCard = typeof s.reportCard.$inferSelect;

/** Bulletin d'une période : versions, version courante, contenu (figé si validé ou publié) et écart avec les notes actuelles. */
export async function studentBulletin(studentId: string, period: Period) {
  const versions = await transaction((tx) =>
    tx.select().from(s.reportCard).where(and(eq(s.reportCard.studentId, studentId), eq(s.reportCard.periodId, period.id))).orderBy(desc(s.reportCard.version)),
  );
  const current = versions[0] ?? null;
  const live = await computeBulletin(studentId, period, current);
  const frozen = current && current.state !== "provisoire" ? (current.snapshot as BulletinData) : null;
  const data = frozen ?? live;
  // Un bulletin figé dont les moyennes ne correspondent plus aux notes : à corriger.
  const changed = frozen
    ? live.lines.filter((l) => frozen.lines.find((f) => f.subject === l.subject)?.average !== l.average).map((l) => l.subject)
        .concat(frozen.lines.filter((f) => !live.lines.some((l) => l.subject === f.subject)).map((f) => f.subject))
    : [];
  return { versions, current, data, changed };
}

/** Bulletins publiés d'un élève (familles, élève). */
export async function publishedBulletins(studentId: string) {
  return transaction((tx) =>
    tx
      .select({ card: s.reportCard, period: s.period })
      .from(s.reportCard)
      .innerJoin(s.period, eq(s.period.id, s.reportCard.periodId))
      .where(and(eq(s.reportCard.studentId, studentId), eq(s.reportCard.state, "publie")))
      .orderBy(asc(s.period.startsOn), desc(s.reportCard.version)),
  );
}
