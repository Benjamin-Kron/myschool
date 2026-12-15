import "server-only";
import { notFound } from "next/navigation";
import { and, asc, desc, eq, ilike, inArray, isNull, or, sql, type SQL } from "drizzle-orm";
import * as s from "@/db/schema";
import { activeOn } from "@/lib/data/active";
import type { Tx } from "@/db/client";
import { type Viewer } from "@/lib/dal";
import { transaction } from "@/db/client";
import { can, seesWholeSchool } from "@/lib/rules/access";
import { currentConsent, custodyWarning, type GuardianLink } from "@/lib/rules/privacy";
import { today } from "@/lib/format";

/** Élèves que l'utilisateur peut voir : tout l'établissement, ses classes (professeur) ou ses enfants (parent). */
async function scopeStudentIds(tx: Tx, v: Viewer): Promise<SQL | undefined> {
  if (seesWholeSchool(v.role)) return undefined;
  if (v.role === "professeur" && v.staffId) {
    // Ses classes, et les élèves de ses groupes (spécialités).
    const classIds = tx.select({ id: s.teaching.classId }).from(s.teaching).where(eq(s.teaching.staffId, v.staffId));
    const groupIds = tx.select({ id: s.teaching.groupId }).from(s.teaching).where(eq(s.teaching.staffId, v.staffId));
    const groupStudents = tx
      .select({ id: s.groupMembership.studentId })
      .from(s.groupMembership)
      .where(and(inArray(s.groupMembership.groupId, groupIds), activeOn(s.groupMembership, today())));
    return or(inArray(s.enrollment.classId, classIds), inArray(s.student.id, groupStudents));
  }
  if (v.role === "parent" && v.personId) {
    const kids = tx
      .select({ id: s.studentPerson.studentId })
      .from(s.studentPerson)
      .where(and(eq(s.studentPerson.personId, v.personId), isNull(s.studentPerson.endsOn)));
    return inArray(s.student.id, kids);
  }
  if (v.role === "eleve" && v.studentId) return eq(s.student.id, v.studentId);
  return sql`false`;
}

export type StudentListItem = Awaited<ReturnType<typeof listStudents>>["rows"][number];

export async function listStudents(v: Viewer, opts: { q?: string; classId?: string }) {
  return transaction(async (tx) => {
    const scope = await scopeStudentIds(tx, v);
    const q = opts.q?.trim();
    const where = and(
      eq(s.schoolYear.isCurrent, true),
      scope,
      opts.classId ? eq(s.enrollment.classId, opts.classId) : undefined,
      q
        ? or(ilike(s.student.lastName, `%${q}%`), ilike(s.student.firstNames, `%${q}%`), ilike(s.student.studentNumber, `%${q}%`))
        : undefined,
    );
    const rows = await tx
      .select({
        id: s.student.id,
        number: s.student.studentNumber,
        lastName: s.student.lastName,
        firstNames: s.student.firstNames,
        birthDate: s.student.birthDate,
        className: s.schoolClass.name,
        classId: s.schoolClass.id,
        levelSort: s.level.sort,
        track: s.track.code,
        regime: s.enrollment.regime,
        hasAlert: s.healthRecord.hasAlert,
        plans: sql<string[]>`coalesce((select array_agg(distinct sp.kind::text) from support_plan sp where sp.student_id = ${s.student.id} and sp.ends_on is null), '{}')`,
      })
      .from(s.student)
      .innerJoin(s.enrollment, and(eq(s.enrollment.studentId, s.student.id), activeOn(s.enrollment, today())))
      .innerJoin(s.schoolYear, eq(s.schoolYear.id, s.enrollment.yearId))
      .innerJoin(s.level, eq(s.level.id, s.enrollment.levelId))
      .leftJoin(s.schoolClass, eq(s.schoolClass.id, s.enrollment.classId))
      .leftJoin(s.track, eq(s.track.id, s.enrollment.trackId))
      .leftJoin(s.healthRecord, eq(s.healthRecord.studentId, s.student.id))
      .where(where)
      .orderBy(asc(s.level.sort), asc(s.schoolClass.name), asc(s.student.lastName), asc(s.student.firstNames));

    const showAlert = can(v.role, "sante_alerte");
    return {
      rows: rows.map((r) => ({ ...r, hasAlert: showAlert ? !!r.hasAlert : false, plans: showAlert ? r.plans : [] })),
    };
  });
}

export async function getStudentFile(v: Viewer, id: string) {
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  return transaction(async (tx) => {
    const scope = await scopeStudentIds(tx, v);
    const [st] = await tx
      .select({
        student: s.student,
        enrollment: s.enrollment,
        className: s.schoolClass.name,
        classId: s.schoolClass.id,
        levelLabel: s.level.label,
        trackCode: s.track.code,
        trackLabel: s.track.label,
        yearLabel: s.schoolYear.label,
        mainTeacherFirst: s.staff.firstName,
        mainTeacherLast: s.staff.lastName,
      })
      .from(s.student)
      .innerJoin(s.enrollment, and(eq(s.enrollment.studentId, s.student.id), activeOn(s.enrollment, today())))
      .innerJoin(s.schoolYear, eq(s.schoolYear.id, s.enrollment.yearId))
      .innerJoin(s.level, eq(s.level.id, s.enrollment.levelId))
      .leftJoin(s.schoolClass, eq(s.schoolClass.id, s.enrollment.classId))
      .leftJoin(s.staff, eq(s.staff.id, s.schoolClass.mainTeacherId))
      .leftJoin(s.track, eq(s.track.id, s.enrollment.trackId))
      .where(and(eq(s.student.id, id), scope))
      .limit(1);
    if (!st) notFound();

    const guardianRows = await tx
      .select({ link: s.studentPerson, person: s.person })
      .from(s.studentPerson)
      .innerJoin(s.person, eq(s.person.id, s.studentPerson.personId))
      .where(eq(s.studentPerson.studentId, id))
      .orderBy(asc(s.studentPerson.contactOrder));

    const todayIso = today();
    const linkFor = (l: typeof s.studentPerson.$inferSelect): GuardianLink => ({
      personId: l.personId,
      residence: l.residence,
      parentalAuthority: l.parentalAuthority,
      canSeeReports: l.canSeeReports,
      canSeeGrades: l.canSeeGrades,
      canSeeAbsences: l.canSeeAbsences,
      canSeeInvoices: l.canSeeInvoices,
      canReceiveMessages: l.canReceiveMessages,
      startsOn: l.startsOn,
      endsOn: l.endsOn,
    });
    const warning = custodyWarning(guardianRows.map((g) => linkFor(g.link)), todayIso);
    // Un parent ne voit que son propre lien.
    const guardians = v.role === "parent" ? guardianRows.filter((g) => g.person.id === v.personId) : guardianRows;

    const personIds = guardianRows.map((g) => g.person.id);
    const siblings = personIds.length
      ? await tx
          .selectDistinct({ id: s.student.id, firstNames: s.student.firstNames, lastName: s.student.lastName, className: s.schoolClass.name })
          .from(s.studentPerson)
          .innerJoin(s.student, eq(s.student.id, s.studentPerson.studentId))
          .innerJoin(s.enrollment, and(eq(s.enrollment.studentId, s.student.id), activeOn(s.enrollment, today())))
          .leftJoin(s.schoolClass, eq(s.schoolClass.id, s.enrollment.classId))
          .where(and(inArray(s.studentPerson.personId, personIds), sql`${s.student.id} <> ${id}`, isNull(s.studentPerson.endsOn), scope))
      : [];

    const consentRows = await tx.select().from(s.consent).where(eq(s.consent.studentId, id)).orderBy(desc(s.consent.signedAt));
    const events = consentRows.map((c) => ({ kind: c.kind, granted: c.granted, signedAt: c.signedAt.toISOString(), expiresOn: c.expiresOn }));
    const consents = s.consentKindEnum.enumValues.map((kind) => ({
      kind,
      current: currentConsent(events, kind, todayIso),
      history: consentRows.filter((c) => c.kind === kind),
    }));

    const groups = await tx
      .select({ name: s.studyGroup.name, kind: s.studyGroup.kind, startsOn: s.groupMembership.startsOn })
      .from(s.groupMembership)
      .innerJoin(s.studyGroup, eq(s.studyGroup.id, s.groupMembership.groupId))
      .where(and(eq(s.groupMembership.studentId, id), activeOn(s.groupMembership, today())));

    let health: null | { hasAlert: boolean; hasRecord: boolean; plans: { kind: string; startsOn: string; accommodations: string | null }[] } = null;
    if (can(v.role, "sante_alerte")) {
      const [h] = await tx.select({ hasAlert: s.healthRecord.hasAlert }).from(s.healthRecord).where(eq(s.healthRecord.studentId, id));
      const plans = await tx
        .select({ kind: s.supportPlan.kind, startsOn: s.supportPlan.startsOn, accommodations: s.supportPlan.accommodations })
        .from(s.supportPlan)
        .where(and(eq(s.supportPlan.studentId, id), isNull(s.supportPlan.endsOn)));
      health = { hasAlert: !!h?.hasAlert, hasRecord: !!h, plans };
    }

    return { ...st, guardians, custodyWarning: v.role === "parent" ? null : warning, siblings, consents, groups, health };
  });
}

/** Enfants qu'un parent peut suivre pour les absences (droit porté par son lien avec chaque enfant). */
export async function absenceRightsOf(personId: string): Promise<Set<string>> {
  const list = await transaction((tx) =>
    tx
      .select({ studentId: s.studentPerson.studentId })
      .from(s.studentPerson)
      .where(and(eq(s.studentPerson.personId, personId), eq(s.studentPerson.canSeeAbsences, true), isNull(s.studentPerson.endsOn))),
  );
  return new Set(list.map((x) => x.studentId));
}
