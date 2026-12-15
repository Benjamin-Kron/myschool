import "server-only";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import * as s from "@/db/schema";
import { transaction } from "@/db/client";
import { activeSql } from "@/lib/data/active";
import { hourLabel, today, WEEKDAY_SHORT } from "@/lib/calendar";

export const GROUP_KIND_LABEL: Record<(typeof s.groupKindEnum.enumValues)[number], string> = {
  lv2: "LV2",
  option: "Option",
  specialite: "Spécialité",
  soutien: "Soutien",
  club: "Club",
  garderie: "Garderie",
  composante_parcours: "Parcours",
};

/** Niveaux où l'élève suit une LV2. */
export const LV2_LEVELS = ["5E", "4E", "3E", "2NDE", "1RE", "TLE"];

/** Scolarité de l'année : inscriptions (classes successives), groupes, et choix possibles. Réservé à l'administration. */
export async function getSchooling(studentId: string) {
  const t = today();
  return transaction(async (tx) => {
    const enrollments = await tx
      .select({
        id: s.enrollment.id,
        classId: s.enrollment.classId,
        className: s.schoolClass.name,
        levelId: s.enrollment.levelId,
        levelCode: s.level.code,
        startsOn: s.enrollment.startsOn,
        endsOn: s.enrollment.endsOn,
      })
      .from(s.enrollment)
      .innerJoin(s.schoolYear, and(eq(s.schoolYear.id, s.enrollment.yearId), eq(s.schoolYear.isCurrent, true)))
      .innerJoin(s.level, eq(s.level.id, s.enrollment.levelId))
      .leftJoin(s.schoolClass, eq(s.schoolClass.id, s.enrollment.classId))
      .where(eq(s.enrollment.studentId, studentId))
      .orderBy(asc(s.enrollment.startsOn));
    // Une inscription annulée avant de commencer (début = fin) n'apparaît pas.
    const history = enrollments.filter((e) => e.endsOn === null || e.endsOn > e.startsOn);
    const current = history.find((e) => e.startsOn <= t && (e.endsOn === null || e.endsOn > t)) ?? null;
    const upcoming = history.find((e) => e.startsOn > t) ?? null;

    const memberships = await tx
      .select({
        id: s.groupMembership.id,
        groupId: s.studyGroup.id,
        name: s.studyGroup.name,
        kind: s.studyGroup.kind,
        barrette: s.studyGroup.barrette,
        startsOn: s.groupMembership.startsOn,
        endsOn: s.groupMembership.endsOn,
      })
      .from(s.groupMembership)
      .innerJoin(s.studyGroup, eq(s.studyGroup.id, s.groupMembership.groupId))
      .where(eq(s.groupMembership.studentId, studentId))
      .orderBy(asc(s.groupMembership.startsOn), asc(s.studyGroup.name));

    const classes = await tx
      .select({ id: s.schoolClass.id, name: s.schoolClass.name, levelCode: s.level.code, levelLabel: s.level.label, size: sql<number>`(select count(*)::int from enrollment e where e.class_id = ${s.schoolClass.id} and ${activeSql("e", t)})`, capacity: s.schoolClass.capacity })
      .from(s.schoolClass)
      .innerJoin(s.level, eq(s.level.id, s.schoolClass.levelId))
      .innerJoin(s.schoolYear, and(eq(s.schoolYear.id, s.schoolClass.yearId), eq(s.schoolYear.isCurrent, true)))
      .orderBy(asc(s.level.sort), asc(s.schoolClass.name));

    const groups = await tx
      .select({
        id: s.studyGroup.id,
        name: s.studyGroup.name,
        kind: s.studyGroup.kind,
        levelId: s.studyGroup.levelId,
        barrette: s.studyGroup.barrette,
        subject: s.studyGroup.subject,
        maxSize: s.studyGroup.maxSize,
        teacher: sql<string | null>`(select st.first_name || ' ' || st.last_name from staff st where st.id = ${s.studyGroup.referentId})`,
        size: sql<number>`(select count(*)::int from group_membership gm where gm.group_id = ${s.studyGroup.id} and ${activeSql("gm", t)})`,
      })
      .from(s.studyGroup)
      .innerJoin(s.schoolYear, and(eq(s.schoolYear.id, s.studyGroup.yearId), eq(s.schoolYear.isCurrent, true)))
      .orderBy(asc(s.studyGroup.barrette), asc(s.studyGroup.name));

    // La scolarité à venir (changement programmé) détermine les choix de spécialités.
    const ref = upcoming ?? current;
    const specialites = groups.filter((g) => g.kind === "specialite" && ref && g.levelId === ref.levelId);

    // Créneaux de chaque barrette (ceux de sa première spécialité), pour l'affichage.
    const slots = specialites.length
      ? await tx
          .select({ groupId: s.seance.groupId, weekday: s.seance.weekday, startsAt: s.seance.startsAt, endsAt: s.seance.endsAt })
          .from(s.seance)
          .where(inArray(s.seance.groupId, specialites.map((g) => g.id)))
          .orderBy(asc(s.seance.weekday), asc(s.seance.startsAt))
      : [];
    const barretteSlots = new Map<string, string>();
    for (const g of specialites) {
      if (barretteSlots.has(g.barrette!)) continue;
      const mine = slots.filter((x) => x.groupId === g.id);
      const days = Array.from(new Set(mine.map((x) => x.weekday)));
      barretteSlots.set(
        g.barrette!,
        days.map((d) => {
          const l = mine.filter((x) => x.weekday === d);
          return `${WEEKDAY_SHORT[d - 1]} ${hourLabel(l[0].startsAt)}–${hourLabel(l[l.length - 1].endsAt)}`;
        }).join(" · "),
      );
    }
    const activeIds = new Set(memberships.filter((m) => m.startsOn <= t && (m.endsOn === null || m.endsOn > t)).map((m) => m.groupId));

    return {
      today: t,
      current,
      upcoming,
      history,
      memberships: memberships.filter((m) => m.endsOn === null || m.endsOn > m.startsOn),
      activeIds,
      classes,
      specialites,
      barretteSlots,
      lv2: groups.filter((g) => g.kind === "lv2"),
      activities: groups.filter((g) => g.kind === "club" || g.kind === "garderie" || g.kind === "option"),
    };
  });
}

export type Schooling = Awaited<ReturnType<typeof getSchooling>>;

/** Spécialités dont les créneaux se chevauchent (même barrette = même créneau). */
export async function overlappingGroups(groupIds: string[]) {
  if (groupIds.length < 2) return [];
  const rows = await transaction((tx) =>
    tx
      .select({ groupId: s.seance.groupId, weekday: s.seance.weekday, startsAt: s.seance.startsAt, name: s.studyGroup.name })
      .from(s.seance)
      .innerJoin(s.studyGroup, eq(s.studyGroup.id, s.seance.groupId))
      .where(inArray(s.seance.groupId, groupIds)),
  );
  const seen = new Map<string, string>();
  const clashes = new Set<string>();
  for (const r of rows) {
    const k = `${r.weekday}|${r.startsAt}`;
    const other = seen.get(k);
    if (other && other !== r.name) clashes.add([other, r.name].sort().join(" et "));
    else seen.set(k, r.name);
  }
  return Array.from(clashes);
}
