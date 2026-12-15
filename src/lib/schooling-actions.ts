"use server";
/**
 * Scolarité d'un élève (administration · CPE) : changement de classe, spécialités, groupes.
 * Rien ne se supprime : l'inscription ou l'appartenance en cours est close à la date d'effet
 * et la nouvelle commence ce jour-là. Emploi du temps, appels, listes de classe et notes
 * suivent d'eux-mêmes, puisqu'ils lisent les inscriptions actives à la date concernée.
 */
import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { and, eq, gt, inArray, lte } from "drizzle-orm";
import { z } from "zod";
import * as s from "@/db/schema";
import { transaction, type Tx } from "@/db/client";
import { audit, getViewer, requireRole } from "@/lib/dal";
import { activeOn } from "@/lib/data/active";
import { getSchooling, LV2_LEVELS, overlappingGroups } from "@/lib/data/schooling";
import { isIsoDay, today } from "@/lib/calendar";

const back = (studentId: string, q: string) => `/eleves/${studentId}?onglet=scolarite&${q}`;
function fail(studentId: string, msg: string): never {
  redirect(back(studentId, `erreur=${encodeURIComponent(msg)}`));
}

/** Date d'effet : aujourd'hui ou plus tard, avant la fin de l'année scolaire. */
async function effectiveDate(tx: Tx, raw: unknown, studentId: string) {
  const d = String(raw ?? "");
  if (!isIsoDay(d)) fail(studentId, "Date d'effet invalide.");
  if (d < today()) fail(studentId, "La date d'effet ne peut pas être passée : les appels et notes déjà saisis restent dans l'ancienne classe.");
  const [year] = await tx.select().from(s.schoolYear).where(eq(s.schoolYear.isCurrent, true)).limit(1);
  if (year && d >= year.endsOn) fail(studentId, "La date d'effet dépasse la fin de l'année scolaire.");
  return d;
}

/** Inscription (ou appartenance) en cours à la date d'effet : close ce jour-là ; celles qui commençaient après sont annulées. */
async function closeAt<T extends typeof s.enrollment | typeof s.groupMembership>(tx: Tx, table: T, ids: string[], effective: string) {
  if (!ids.length) return;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const t = table as any;
  await tx.update(t).set({ endsOn: effective }).where(and(inArray(t.id, ids), lte(t.startsOn, effective)));
  // Déjà programmée plus tard : annulée (début = fin), pour garder la trace.
  await tx.update(t).set({ endsOn: t.startsOn }).where(and(inArray(t.id, ids), gt(t.startsOn, effective)));
}

const ClassSchema = z.object({ studentId: z.uuid(), classId: z.uuid(), reason: z.string().trim().max(200).optional() });

export async function changeClass(formData: FormData) {
  const v = await getViewer();
  requireRole(v, ["admin"]);
  const d = ClassSchema.parse({ studentId: formData.get("studentId"), classId: formData.get("classId"), reason: formData.get("reason") || undefined });

  const done = await transaction(async (tx) => {
    const effective = await effectiveDate(tx, formData.get("effective"), d.studentId);
    const [target] = await tx
      .select({ id: s.schoolClass.id, name: s.schoolClass.name, levelId: s.schoolClass.levelId, capacity: s.schoolClass.capacity })
      .from(s.schoolClass)
      .where(eq(s.schoolClass.id, d.classId));
    if (!target) fail(d.studentId, "Classe inconnue.");

    const all = await tx.select().from(s.enrollment).where(eq(s.enrollment.studentId, d.studentId));
    const base = all.find((e) => e.startsOn <= effective && (e.endsOn === null || e.endsOn > effective));
    if (!base) fail(d.studentId, "Aucune inscription en cours à cette date.");
    if (base!.classId === target.id) fail(d.studentId, `L'élève est déjà en ${target.name} à cette date.`);
    const [from] = base!.classId ? await tx.select({ name: s.schoolClass.name }).from(s.schoolClass).where(eq(s.schoolClass.id, base!.classId)) : [];

    // Clôture de l'inscription en cours (et des changements déjà programmés après cette date).
    const later = all.filter((e) => e.startsOn > effective && (e.endsOn === null || e.endsOn > e.startsOn)).map((e) => e.id);
    await closeAt(tx, s.enrollment, later, effective);
    if (base!.startsOn === effective) {
      // Commencée le jour même : on corrige simplement la classe.
      await tx.update(s.enrollment).set({ classId: target.id, levelId: target.levelId, endsOn: null }).where(eq(s.enrollment.id, base!.id));
    } else {
      await tx.update(s.enrollment).set({ endsOn: effective }).where(eq(s.enrollment.id, base!.id));
      const { id: _id, startsOn: _s, endsOn: _e, createdBy: _c, ...rest } = base!;
      await tx.insert(s.enrollment).values({ ...rest, id: randomUUID(), classId: target.id, levelId: target.levelId, startsOn: effective, endsOn: null, createdBy: v.userId });
    }

    // Changement de niveau : les spécialités de l'ancien niveau s'arrêtent.
    let droppedSpecs: string[] = [];
    if (target.levelId !== base!.levelId) {
      const specs = await tx
        .select({ id: s.groupMembership.id, name: s.studyGroup.name })
        .from(s.groupMembership)
        .innerJoin(s.studyGroup, eq(s.studyGroup.id, s.groupMembership.groupId))
        .where(and(eq(s.groupMembership.studentId, d.studentId), eq(s.studyGroup.kind, "specialite"), activeOn(s.groupMembership, effective)));
      await closeAt(tx, s.groupMembership, specs.map((x) => x.id), effective);
      droppedSpecs = specs.map((x) => x.name);
    }

    await audit(tx, v, "scolarite.classe", "student", d.studentId, { from: from?.name ?? null, to: target.name, effective, reason: d.reason, droppedSpecs });
    return { to: target.name, effective };
  });
  redirect(back(d.studentId, `ok=classe&classe=${encodeURIComponent(done.to)}&le=${done.effective}`));
}

/** Diff d'appartenances : clôt celles qui sortent, ouvre celles qui entrent, à la date d'effet. */
async function applyGroups(tx: Tx, studentId: string, kinds: (typeof s.groupKindEnum.enumValues)[number][], wanted: Set<string>, effective: string) {
  const current = await tx
    .select({ id: s.groupMembership.id, groupId: s.groupMembership.groupId, name: s.studyGroup.name })
    .from(s.groupMembership)
    .innerJoin(s.studyGroup, eq(s.studyGroup.id, s.groupMembership.groupId))
    .where(and(eq(s.groupMembership.studentId, studentId), inArray(s.studyGroup.kind, kinds), activeOn(s.groupMembership, effective)));
  const leaving = current.filter((m) => !wanted.has(m.groupId));
  const keep = new Set(current.map((m) => m.groupId));
  const joining = Array.from(wanted).filter((g) => !keep.has(g));
  // Les mêmes groupes déjà programmés plus tard sont remplacés par ce choix.
  const scheduled = await tx
    .select({ id: s.groupMembership.id })
    .from(s.groupMembership)
    .innerJoin(s.studyGroup, eq(s.studyGroup.id, s.groupMembership.groupId))
    .where(and(eq(s.groupMembership.studentId, studentId), inArray(s.studyGroup.kind, kinds), gt(s.groupMembership.startsOn, effective)));
  await closeAt(tx, s.groupMembership, [...leaving.map((m) => m.id), ...scheduled.map((m) => m.id)], effective);
  if (joining.length) {
    await tx.insert(s.groupMembership).values(joining.map((groupId) => ({ id: randomUUID(), groupId, studentId, startsOn: effective })));
  }
  return { leaving: leaving.map((m) => m.name), joining };
}

export async function setSpecialities(formData: FormData) {
  const v = await getViewer();
  requireRole(v, ["admin"]);
  const studentId = z.uuid().parse(formData.get("studentId"));
  const sc = await getSchooling(studentId);
  const ref = sc.upcoming ?? sc.current;
  if (!ref || !sc.specialites.length) fail(studentId, "Pas de spécialités à ce niveau.");

  // Une spécialité par barrette.
  const barrettes = Array.from(new Set(sc.specialites.map((g) => g.barrette!))).sort();
  const chosen: string[] = [];
  for (const b of barrettes) {
    const id = String(formData.get(`barrette_${b}`) ?? "");
    const g = sc.specialites.find((x) => x.id === id && x.barrette === b);
    if (!g) fail(studentId, `Choisissez une spécialité dans la barrette ${b}.`);
    chosen.push(g!.id);
  }
  const clashes = await overlappingGroups(chosen);
  if (clashes.length) fail(studentId, `Emplois du temps incompatibles : ${clashes.join(", ")}.`);
  for (const id of chosen) {
    const g = sc.specialites.find((x) => x.id === id)!;
    if (!sc.activeIds.has(id) && g.maxSize && g.size >= g.maxSize) fail(studentId, `${g.name} est complète (${g.size}/${g.maxSize}).`);
  }

  const res = await transaction(async (tx) => {
    const effective = await effectiveDate(tx, formData.get("effective"), studentId);
    const r = await applyGroups(tx, studentId, ["specialite"], new Set(chosen), effective);
    if (r.leaving.length || r.joining.length) {
      await audit(tx, v, "scolarite.specialites", "student", studentId, { effective, quitte: r.leaving, rejoint: r.joining.map((id) => sc.specialites.find((g) => g.id === id)?.name) });
    }
    return { changed: r.leaving.length + r.joining.length, effective };
  });
  redirect(back(studentId, res.changed ? `ok=specialites&le=${res.effective}` : "ok=inchange"));
}

export async function setGroups(formData: FormData) {
  const v = await getViewer();
  requireRole(v, ["admin"]);
  const studentId = z.uuid().parse(formData.get("studentId"));
  const sc = await getSchooling(studentId);
  const ref = sc.upcoming ?? sc.current;

  const wanted = new Set<string>();
  const lv2 = String(formData.get("lv2") ?? "");
  if (lv2) {
    if (!ref || !LV2_LEVELS.includes(ref.levelCode)) fail(studentId, "Pas de LV2 à ce niveau.");
    if (!sc.lv2.some((g) => g.id === lv2)) fail(studentId, "LV2 inconnue.");
    wanted.add(lv2);
  }
  for (const id of formData.getAll("activite").map(String)) {
    const g = sc.activities.find((x) => x.id === id);
    if (!g) fail(studentId, "Activité inconnue.");
    if (!sc.activeIds.has(id) && g!.maxSize && g!.size >= g!.maxSize) fail(studentId, `${g!.name} est complet (${g!.size}/${g!.maxSize}).`);
    wanted.add(id);
  }

  const res = await transaction(async (tx) => {
    const effective = await effectiveDate(tx, formData.get("effective"), studentId);
    const r = await applyGroups(tx, studentId, ["lv2", "club", "garderie", "option"], wanted, effective);
    const names = new Map([...sc.lv2, ...sc.activities].map((g) => [g.id, g.name]));
    if (r.leaving.length || r.joining.length) {
      await audit(tx, v, "scolarite.groupes", "student", studentId, { effective, quitte: r.leaving, rejoint: r.joining.map((id) => names.get(id)) });
    }
    return { changed: r.leaving.length + r.joining.length, effective };
  });
  redirect(back(studentId, res.changed ? `ok=groupes&le=${res.effective}` : "ok=inchange"));
}
