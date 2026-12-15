import "server-only";
import { notFound } from "next/navigation";
import { and, asc, eq, gte, inArray, lte, or, sql, type SQL } from "drizzle-orm";
import * as s from "@/db/schema";
import { rows, transaction } from "@/db/client";
import { type Viewer } from "@/lib/dal";
import { addDays, nowTime, today, weekday } from "@/lib/calendar";
import { can } from "@/lib/rules/access";
import { activeOn, activeSql } from "@/lib/data/active";
import { reachesReportThreshold, rollCallState, unjustifiedHalfDays, type AbsenceEntry, type RollCallState } from "@/lib/rules/absences";

export const STATE_LABEL: Record<RollCallState, string> = {
  fait: "Fait",
  non_fait: "Non fait",
  en_cours: "En cours",
  a_venir: "À venir",
  prof_absent: "Professeur absent",
};

export const STATUS_LABEL: Record<(typeof s.absenceStatusEnum.enumValues)[number], string> = {
  non_justifiee: "Non justifiée",
  justifiee: "Justifiée",
  en_attente_justificatif: "En attente de justificatif",
  refusee: "Motif refusé",
};

export const ORIGIN_LABEL: Record<(typeof s.absenceOriginEnum.enumValues)[number], string> = {
  appel: "Appel",
  parent: "Signalée par la famille",
  vie_scolaire: "Vie scolaire",
};

const nowIso = () => `${today()}T${nowTime()}`;

export function manageAttendance(v: Viewer) {
  return v.role === "admin";
}

/** Classe d'un élève à une date (aujourd'hui par défaut). */
export async function classOfStudent(studentId: string, day: string = today()) {
  const [row] = await transaction((tx) =>
    tx
      .select({ id: s.schoolClass.id, name: s.schoolClass.name })
      .from(s.enrollment)
      .innerJoin(s.schoolClass, eq(s.schoolClass.id, s.enrollment.classId))
      .where(and(eq(s.enrollment.studentId, studentId), activeOn(s.enrollment, day))),
  );
  return row ?? null;
}

/** Séances suivies par un élève à une date : celles de sa classe et celles de ses groupes (spécialités). */
function seancesOfStudent(studentId: string, day: string): SQL {
  return or(
    sql`${s.seance.classId} in (select e.class_id from enrollment e where e.student_id = ${studentId} and ${activeSql("e", day)})`,
    sql`${s.seance.groupId} in (select gm.group_id from group_membership gm where gm.student_id = ${studentId} and ${activeSql("gm", day)})`,
  )!;
}

/** Séances d'une classe : cours de la classe entière, et groupes de spécialité où elle a des élèves. */
function seancesOfClass(classId: string, day: string): SQL {
  return or(
    eq(s.seance.classId, classId),
    sql`${s.seance.groupId} in (select gm.group_id from group_membership gm join enrollment e on e.student_id = gm.student_id
        where e.class_id = ${classId} and ${activeSql("e", day)} and ${activeSql("gm", day)})`,
  )!;
}

/** Cours d'un élève sur une journée (vue élève : pas d'état d'appel). */
export async function studentDay(studentId: string, day: string) {
  return seances(and(seancesOfStudent(studentId, day), eq(s.seance.weekday, weekday(day))));
}

/* ------------------------------------------------------------------ */
/* Séances et état des appels                                          */
/* ------------------------------------------------------------------ */

export type SeanceSlot = {
  id: string;
  weekday: number;
  startsAt: string;
  endsAt: string;
  subject: string;
  room: string | null;
  takesRollCall: boolean;
  /** Cours de la classe entière, ou d'un groupe (spécialité) : `className` porte alors le nom du groupe. */
  classId: string | null;
  groupId: string | null;
  className: string;
  staffId: string;
  teacher: string;
};

async function seances(where: ReturnType<typeof and>) {
  return transaction((tx) =>
    tx
      .select({
        id: s.seance.id,
        weekday: s.seance.weekday,
        startsAt: s.seance.startsAt,
        endsAt: s.seance.endsAt,
        subject: s.seance.subject,
        room: s.seance.room,
        takesRollCall: s.seance.takesRollCall,
        classId: s.seance.classId,
        groupId: s.seance.groupId,
        className: sql<string>`coalesce(${s.schoolClass.name}, ${s.studyGroup.name})`,
        staffId: s.staff.id,
        teacher: sql<string>`${s.staff.firstName} || ' ' || ${s.staff.lastName}`,
      })
      .from(s.seance)
      .leftJoin(s.schoolClass, eq(s.schoolClass.id, s.seance.classId))
      .leftJoin(s.studyGroup, eq(s.studyGroup.id, s.seance.groupId))
      .leftJoin(s.level, sql`${s.level.id} = coalesce(${s.schoolClass.levelId}, ${s.studyGroup.levelId})`)
      .innerJoin(s.staff, eq(s.staff.id, s.seance.staffId))
      .where(where)
      .orderBy(asc(s.seance.weekday), asc(s.seance.startsAt), asc(s.level.sort), sql`coalesce(${s.schoolClass.name}, ${s.studyGroup.name})`),
  );
}

export type SlotWithState = SeanceSlot & {
  day: string;
  state: RollCallState | null;
  validatedAt: Date | null;
  rollCallId: string | null;
  absents: number;
  retards: number;
};

/** Ajoute à chaque séance d'une liste l'état de son appel au jour donné (null si pas d'appel attendu). */
async function withStates(list: SeanceSlot[], dayOf: (x: SeanceSlot) => string): Promise<SlotWithState[]> {
  if (!list.length) return [];
  const days = Array.from(new Set(list.map(dayOf)));
  const ids = list.map((x) => x.id);
  const calls = await transaction((tx) =>
    tx
      .select({
        id: s.rollCall.id,
        seanceId: s.rollCall.seanceId,
        day: s.rollCall.day,
        validatedAt: s.rollCall.validatedAt,
        absents: sql<number>`(select count(*)::int from absence a where a.roll_call_id = ${s.rollCall.id} and a.kind = 'absence')`,
        retards: sql<number>`(select count(*)::int from absence a where a.roll_call_id = ${s.rollCall.id} and a.kind = 'retard')`,
      })
      .from(s.rollCall)
      .where(and(inArray(s.rollCall.seanceId, ids), inArray(s.rollCall.day, days))),
  );
  const absentTeachers = await transaction((tx) =>
    tx.select({ staffId: s.teacherAbsence.staffId, day: s.teacherAbsence.day }).from(s.teacherAbsence).where(inArray(s.teacherAbsence.day, days)),
  );
  const callBy = new Map(calls.map((c) => [`${c.seanceId}|${c.day}`, c]));
  const absent = new Set(absentTeachers.map((a) => `${a.staffId}|${a.day}`));
  const now = nowIso();
  return list.map((x) => {
    const day = dayOf(x);
    const c = callBy.get(`${x.id}|${day}`);
    const state = x.takesRollCall
      ? rollCallState({ start: `${day}T${x.startsAt}`, end: `${day}T${x.endsAt}`, validatedAt: c?.validatedAt.toISOString() ?? null, teacherAbsent: absent.has(`${x.staffId}|${day}`) && !c }, now)
      : null;
    return { ...x, day, state, validatedAt: c?.validatedAt ?? null, rollCallId: c?.id ?? null, absents: c?.absents ?? 0, retards: c?.retards ?? 0 };
  });
}

/** Cours d'un professeur sur une journée. */
export async function teacherDay(v: Viewer, day: string) {
  if (!v.staffId) return [];
  const list = await seances(and(eq(s.seance.staffId, v.staffId), eq(s.seance.weekday, weekday(day))));
  return withStates(list, () => day);
}

/** Emploi du temps d'une semaine : celui du professeur connecté, ou d'une classe (direction, vie scolaire). */
export async function weekTimetable(v: Viewer, monday: string, opts: { classId?: string; staffId?: string; studentId?: string }) {
  const where = opts.staffId
    ? eq(s.seance.staffId, opts.staffId)
    : opts.studentId
      ? seancesOfStudent(opts.studentId, monday)
      : opts.classId
        ? seancesOfClass(opts.classId, monday)
        : sql`false`;
  const list = await seances(and(where));
  return withStates(list, (x) => addDays(monday, x.weekday - 1));
}

/* ------------------------------------------------------------------ */
/* Feuille d'appel                                                     */
/* ------------------------------------------------------------------ */

export async function getRollCallSheet(v: Viewer, seanceId: string, day: string) {
  if (!/^[0-9a-f-]{36}$/.test(seanceId)) notFound();
  const [x] = await seances(and(eq(s.seance.id, seanceId)));
  if (!x || !x.takesRollCall || weekday(day) !== x.weekday) notFound();
  if (!(manageAttendance(v) || (v.role === "professeur" && v.staffId === x.staffId))) notFound();
  const [slot] = await withStates([x], () => day);

  const data = await transaction(async (tx) => {
    const students = await tx
      .select({
        id: s.student.id,
        lastName: s.student.lastName,
        firstNames: s.student.firstNames,
        hasAlert: s.healthRecord.hasAlert,
        plans: sql<string[]>`coalesce((select array_agg(distinct sp.kind::text) from support_plan sp where sp.student_id = ${s.student.id} and sp.ends_on is null), '{}')`,
      })
      .from(s.student)
      .leftJoin(s.healthRecord, eq(s.healthRecord.studentId, s.student.id))
      // Élèves inscrits dans la classe (ou membres du groupe) à la date du cours.
      .where(
        x.groupId
          ? sql`${s.student.id} in (select gm.student_id from group_membership gm where gm.group_id = ${x.groupId} and ${activeSql("gm", day)})`
          : sql`${s.student.id} in (select e.student_id from enrollment e where e.class_id = ${x.classId} and ${activeSql("e", day)})`,
      )
      .orderBy(asc(s.student.lastName), asc(s.student.firstNames));
    const ids = students.map((st) => st.id);
    const entries = ids.length
      ? await tx.select().from(s.absence).where(and(inArray(s.absence.studentId, ids), eq(s.absence.day, day)))
      : [];
    const [by] = slot.rollCallId
      ? await tx
          .select({ name: sql<string>`${s.staff.firstName} || ' ' || ${s.staff.lastName}` })
          .from(s.rollCall)
          .innerJoin(s.staff, eq(s.staff.id, s.rollCall.validatedBy))
          .where(eq(s.rollCall.id, slot.rollCallId))
      : [];
    return { students, entries, validatedBy: by?.name ?? null };
  });

  const overlaps = (e: { startsAt: string; endsAt: string }) => e.startsAt < x.endsAt && x.startsAt < e.endsAt;
  const showAlert = can(v.role, "sante_alerte");
  const now = nowTime();
  const open = day < today() || (day === today() && now >= addMinutes(x.startsAt, -10));

  return {
    slot,
    open,
    validatedBy: data.validatedBy,
    students: data.students.map((st) => {
      const mine = data.entries.find((e) => e.studentId === st.id && e.rollCallId === slot.rollCallId && slot.rollCallId);
      const reported = data.entries.find((e) => e.studentId === st.id && e.origin !== "appel" && e.kind === "absence" && overlaps(e));
      const state: "present" | "absent" | "retard" = mine ? (mine.kind === "retard" ? "retard" : "absent") : reported ? "absent" : "present";
      return {
        id: st.id,
        name: `${st.lastName} ${st.firstNames}`,
        hasAlert: showAlert && !!st.hasAlert,
        plans: showAlert ? st.plans : [],
        state,
        minutesLate: mine?.minutesLate ?? null,
        reported: reported ? { origin: reported.origin, status: reported.status, reason: reported.reason } : null,
      };
    }),
  };
}

function addMinutes(time: string, n: number) {
  const [h, m] = time.split(":").map(Number);
  const t = h * 60 + m + n;
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}

/* ------------------------------------------------------------------ */
/* Vie scolaire                                                        */
/* ------------------------------------------------------------------ */

export async function schoolDayOverview(day: string) {
  const list = await seances(and(eq(s.seance.weekday, weekday(day)), eq(s.seance.takesRollCall, true)));
  const slots = await withStates(list, () => day);
  const absentTeachers = await transaction((tx) =>
    tx
      .select({
        id: s.staff.id,
        name: sql<string>`${s.staff.firstName} || ' ' || ${s.staff.lastName}`,
        subjects: s.staff.subjects,
        reason: s.teacherAbsence.reason,
      })
      .from(s.teacherAbsence)
      .innerJoin(s.staff, eq(s.staff.id, s.teacherAbsence.staffId))
      .where(eq(s.teacherAbsence.day, day)),
  );
  const students = await absenceGroups({ from: day, to: day });
  return { slots, absentTeachers, students };
}

export type AbsenceGroup = Awaited<ReturnType<typeof absenceGroups>>[number];

/**
 * Absences et retards regroupés par élève, jour et type (une ligne = « absent mardi, 3 séances »).
 * Le statut affiché est le moins favorable du groupe.
 */
export async function absenceGroups(f: { from: string; to: string; kind?: "absence" | "retard"; status?: string; studentId?: string; pendingOnly?: boolean }) {
  return transaction(async (tx) => {
    const r = await rows<{
      student_id: string; day: string; kind: "absence" | "retard"; last_name: string; first_names: string; class_name: string | null; class_id: string | null;
      n: number; first_start: string; last_end: string; minutes_late: number | null; statuses: string[]; origins: string[]; reasons: string[] | null; ids: string[];
    }>(
      tx.execute(sql`
        select a.student_id, a.day::text as day, a.kind::text as kind, st.last_name, st.first_names, c.name as class_name, c.id as class_id,
               count(*)::int as n, min(a.starts_at) as first_start, max(a.ends_at) as last_end, max(a.minutes_late)::int as minutes_late,
               array_agg(distinct a.status::text) as statuses, array_agg(distinct a.origin::text) as origins,
               array_remove(array_agg(distinct a.reason), null) as reasons, array_agg(a.id::text) as ids
        from absence a
        join student st on st.id = a.student_id
        left join enrollment e on e.student_id = st.id and e.starts_on <= a.day and (e.ends_on is null or e.ends_on > a.day)
        left join class c on c.id = e.class_id
        where a.day between ${f.from} and ${f.to}
          ${f.kind ? sql`and a.kind = ${f.kind}` : sql``}
          ${f.studentId ? sql`and a.student_id = ${f.studentId}` : sql``}
        group by a.student_id, a.day, a.kind, st.last_name, st.first_names, c.name, c.id
        order by a.day desc, c.name, st.last_name`),
    );
    const order = ["refusee", "non_justifiee", "en_attente_justificatif", "justifiee"] as const;
    return r
      .map((g) => {
        const status = order.find((o) => g.statuses.includes(o)) ?? "non_justifiee";
        return {
          key: `${g.student_id}|${g.day}|${g.kind}`,
          studentId: g.student_id,
          day: g.day,
          kind: g.kind,
          name: `${g.last_name} ${g.first_names}`,
          className: g.class_name,
          classId: g.class_id,
          count: g.n,
          from: g.first_start,
          to: g.last_end,
          minutesLate: g.minutes_late,
          status,
          mixed: g.statuses.length > 1,
          origins: g.origins,
          reason: g.reasons?.[0] ?? null,
        };
      })
      .filter((g) => (!f.status || g.status === f.status) && (!f.pendingOnly || g.status === "non_justifiee" || g.status === "en_attente_justificatif"));
  });
}

/** Élèves atteignant le seuil de demi-journées non justifiées sur le mois (AAAA-MM). */
export async function thresholdReport(month: string) {
  return transaction(async (tx) => {
    const [school] = await tx.select({ settings: s.school.settings }).from(s.school).limit(1);
    const threshold = school?.settings.absenceReportThreshold ?? 4;
    const list = await tx
      .select({ id: s.absence.id, studentId: s.absence.studentId, day: s.absence.day, startsAt: s.absence.startsAt, endsAt: s.absence.endsAt, status: s.absence.status, kind: s.absence.kind, origin: s.absence.origin })
      .from(s.absence)
      .where(and(gte(s.absence.day, `${month}-01`), lte(s.absence.day, `${month}-31`), eq(s.absence.kind, "absence"), eq(s.absence.status, "non_justifiee")));
    const entries: AbsenceEntry[] = list.map((a) => ({ id: a.id, studentId: a.studentId, kind: a.kind, origin: a.origin, start: `${a.day}T${a.startsAt}`, end: `${a.day}T${a.endsAt}`, status: a.status }));
    const ids = Array.from(new Set(entries.map((e) => e.studentId)));
    const flagged = ids
      .map((id) => ({ id, halfDays: unjustifiedHalfDays(entries, id, month) }))
      .filter((x) => reachesReportThreshold(x.halfDays, threshold));
    if (!flagged.length) return { threshold, students: [] };
    const names = await tx
      .select({ id: s.student.id, lastName: s.student.lastName, firstNames: s.student.firstNames, className: s.schoolClass.name })
      .from(s.student)
      .leftJoin(s.enrollment, and(eq(s.enrollment.studentId, s.student.id), activeOn(s.enrollment, today())))
      .leftJoin(s.schoolClass, eq(s.schoolClass.id, s.enrollment.classId))
      .where(inArray(s.student.id, flagged.map((x) => x.id)));
    return {
      threshold,
      students: flagged
        .map((x) => {
          const n = names.find((y) => y.id === x.id)!;
          return { ...x, name: `${n.lastName} ${n.firstNames}`, className: n.className };
        })
        .sort((a, b) => b.halfDays - a.halfDays),
    };
  });
}

/** Résumé et détail des absences d'un élève sur l'année, pour son dossier. */
export async function studentAttendance(studentId: string, yearStart: string) {
  const groups = await absenceGroups({ from: yearStart, to: today(), studentId });
  const halfDays = (pred: (g: AbsenceGroup) => boolean) =>
    groups.filter((g) => g.kind === "absence" && pred(g)).reduce((n, g) => n + (g.from < "12:00" && g.to > "13:00" ? 2 : 1), 0);
  return {
    groups,
    absenceHalfDays: halfDays(() => true),
    unjustifiedHalfDays: halfDays((g) => g.status === "non_justifiee" || g.status === "refusee"),
    pending: groups.filter((g) => g.status === "en_attente_justificatif").length,
    retards: groups.filter((g) => g.kind === "retard").length,
  };
}

/** Nom d'un membre du personnel (null si l'identifiant est inconnu). */
export async function staffName(staffId: string): Promise<string | null> {
  if (!/^[0-9a-f-]{36}$/.test(staffId)) return null;
  const [r] = await transaction((tx) =>
    tx.select({ name: sql<string>`${s.staff.firstName} || ' ' || ${s.staff.lastName}` }).from(s.staff).where(eq(s.staff.id, staffId)).limit(1),
  );
  return r?.name ?? null;
}
