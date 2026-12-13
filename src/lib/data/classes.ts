import "server-only";
import { notFound } from "next/navigation";
import { and, asc, eq, isNull, sql } from "drizzle-orm";
import * as s from "@/db/schema";
import { rows } from "@/db/client";
import { asViewer, type Viewer } from "@/lib/dal";
import { seesWholeSchool } from "@/lib/rules/access";

export async function listClasses(v: Viewer) {
  return asViewer(v, async (tx) => {
    const mine = v.role === "professeur" && v.staffId
      ? sql`${s.schoolClass.id} in (select class_id from teaching where staff_id = ${v.staffId})`
      : seesWholeSchool(v.role) ? undefined : sql`false`;
    return tx
      .select({
        id: s.schoolClass.id,
        name: s.schoolClass.name,
        level: s.level.label,
        stage: s.level.stage,
        room: s.schoolClass.room,
        mainTeacher: sql<string | null>`${s.staff.firstName} || ' ' || ${s.staff.lastName}`,
        size: sql<number>`(select count(*)::int from enrollment e where e.class_id = ${s.schoolClass.id} and e.ends_on is null)`,
        bi: sql<number>`(select count(*)::int from enrollment e join track t on t.id = e.track_id where e.class_id = ${s.schoolClass.id} and t.code = 'BI' and e.ends_on is null)`,
        bfi: sql<number>`(select count(*)::int from enrollment e join track t on t.id = e.track_id where e.class_id = ${s.schoolClass.id} and t.code = 'BFI' and e.ends_on is null)`,
        alerts: sql<number>`(select count(*)::int from enrollment e join health_record h on h.student_id = e.student_id where e.class_id = ${s.schoolClass.id} and h.has_alert and e.ends_on is null)`,
      })
      .from(s.schoolClass)
      .innerJoin(s.level, eq(s.level.id, s.schoolClass.levelId))
      .innerJoin(s.schoolYear, and(eq(s.schoolYear.id, s.schoolClass.yearId), eq(s.schoolYear.isCurrent, true)))
      .leftJoin(s.staff, eq(s.staff.id, s.schoolClass.mainTeacherId))
      .where(mine)
      .orderBy(asc(s.level.sort), asc(s.schoolClass.name));
  });
}

export async function getClass(v: Viewer, id: string) {
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const all = await listClasses(v);
  const cls = all.find((c) => c.id === id);
  if (!cls) notFound();
  const teachings = await asViewer(v, (tx) =>
    tx
      .select({ subject: s.teaching.subject, hours: s.teaching.weeklyHours, coefficient: s.teaching.coefficient, first: s.staff.firstName, last: s.staff.lastName, staffId: s.staff.id })
      .from(s.teaching)
      .innerJoin(s.staff, eq(s.staff.id, s.teaching.staffId))
      .where(eq(s.teaching.classId, id))
      .orderBy(asc(s.teaching.subject)),
  );
  return { cls, teachings };
}

export async function schoolStats(v: Viewer) {
  return asViewer(v, async (tx) => {
    const [r] = await rows<Record<string, number>>(
      tx.execute(sql`
        select
          (select count(*)::int from enrollment e join school_year y on y.id = e.year_id and y.is_current where e.ends_on is null) as students,
          (select count(*)::int from class c join school_year y on y.id = c.year_id and y.is_current) as classes,
          (select count(*)::int from staff where function = 'professeur' and ends_on is null) as teachers,
          (select count(*)::int from health_record where has_alert) as health_alerts,
          (select count(*)::int from support_plan where ends_on is null) as plans,
          (select count(distinct student_id)::int from student_person where residence = 'alternee' and ends_on is null) as shared_custody,
          (select count(*)::int from (
             select distinct on (student_id) student_id, granted from consent where kind = 'sms' order by student_id, signed_at desc
           ) c where not c.granted) as no_sms,
          (select count(*)::int from enrollment e join track t on t.id = e.track_id where t.code = 'BI' and e.ends_on is null) as bi,
          (select count(*)::int from enrollment e join track t on t.id = e.track_id where t.code = 'BFI' and e.ends_on is null) as bfi
      `),
    );
    return r;
  });
}

export async function teacherOverview(v: Viewer) {
  if (!v.staffId) return null;
  return asViewer(v, async (tx) => {
    const [me] = await tx.select().from(s.staff).where(eq(s.staff.id, v.staffId!));
    const teach = await tx
      .select({ classId: s.schoolClass.id, className: s.schoolClass.name, subject: s.teaching.subject, hours: s.teaching.weeklyHours })
      .from(s.teaching)
      .innerJoin(s.schoolClass, eq(s.schoolClass.id, s.teaching.classId))
      .where(eq(s.teaching.staffId, v.staffId!));
    const mainOf = await tx.select({ id: s.schoolClass.id, name: s.schoolClass.name }).from(s.schoolClass).where(eq(s.schoolClass.mainTeacherId, v.staffId!));
    return { me, rows: teach, mainOf };
  });
}

export async function listAudit(v: Viewer) {
  return asViewer(v, (tx) =>
    tx
      .select({ id: s.auditLog.id, at: s.auditLog.at, action: s.auditLog.action, entity: s.auditLog.entity, entityId: s.auditLog.entityId, role: s.auditLog.role, user: s.appUser.displayName, student: sql<string | null>`(select st.first_names || ' ' || st.last_name from student st where st.id::text = ${s.auditLog.entityId})` })
      .from(s.auditLog)
      .leftJoin(s.appUser, eq(s.appUser.id, s.auditLog.userId))
      .orderBy(sql`${s.auditLog.at} desc`)
      .limit(200),
  );
}

export async function listPersonas() {
  const { getDb } = await import("@/db/client");
  const db = await getDb();
  return db
    .select({ id: s.membership.id, role: s.membership.role, label: s.membership.demoLabel, name: s.appUser.displayName, school: s.school.name, city: s.school.city })
    .from(s.membership)
    .innerJoin(s.appUser, eq(s.appUser.id, s.membership.userId))
    .innerJoin(s.school, eq(s.school.id, s.membership.schoolId))
    .where(and(sql`${s.membership.demoLabel} is not null`, isNull(s.membership.endsOn)));
}
