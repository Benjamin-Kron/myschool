import "server-only";
import { notFound } from "next/navigation";
import { and, asc, eq, isNull, sql } from "drizzle-orm";
import * as s from "@/db/schema";
import { activeSql } from "@/lib/data/active";
import { today } from "@/lib/calendar";
import { type Viewer } from "@/lib/dal";
import { transaction } from "@/db/client";
import { seesWholeSchool } from "@/lib/rules/access";

export async function listClasses(v: Viewer) {
  return transaction(async (tx) => {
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
        size: sql<number>`(select count(*)::int from enrollment e where e.class_id = ${s.schoolClass.id} and ${activeSql("e", today())})`,
        alerts: sql<number>`(select count(*)::int from enrollment e join health_record h on h.student_id = e.student_id where e.class_id = ${s.schoolClass.id} and h.has_alert and ${activeSql("e", today())})`,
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
  const teachings = await transaction((tx) =>
    tx
      .select({ subject: s.teaching.subject, hours: s.teaching.weeklyHours, coefficient: s.teaching.coefficient, first: s.staff.firstName, last: s.staff.lastName, staffId: s.staff.id })
      .from(s.teaching)
      .innerJoin(s.staff, eq(s.staff.id, s.teaching.staffId))
      .where(eq(s.teaching.classId, id))
      .orderBy(asc(s.teaching.subject)),
  );
  return { cls, teachings };
}

export async function listAudit() {
  return transaction((tx) =>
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
    .innerJoin(s.school, sql`true`)
    .where(and(sql`${s.membership.demoLabel} is not null`, isNull(s.membership.endsOn)));
}
