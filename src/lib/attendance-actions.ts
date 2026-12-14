"use server";
/**
 * Actions de la vie scolaire : validation d'un appel, décision sur les absences.
 * Chaque écriture est vérifiée côté serveur (rôle et lien avec la séance) et journalisée.
 */
import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import * as s from "@/db/schema";
import { transaction } from "@/db/client";
import { audit, getViewer } from "@/lib/dal";
import { getRollCallSheet, manageAttendance } from "@/lib/data/attendance";
import { isIsoDay } from "@/lib/calendar";
import { applyRollCall, type AbsenceEntry } from "@/lib/rules/absences";

const MarksSchema = z.array(
  z.object({
    studentId: z.uuid(),
    state: z.enum(["present", "absent", "retard"]),
    minutesLate: z.number().int().min(0).max(240).optional(),
  }),
);

export type SaveRollCallState = { status: "idle" } | { status: "error"; message: string };

export async function saveRollCall(seanceId: string, day: string, _prev: SaveRollCallState, formData: FormData): Promise<SaveRollCallState> {
  const v = await getViewer();
  if (!isIsoDay(day)) return { status: "error", message: "Date invalide." };
  const sheet = await getRollCallSheet(v, seanceId, day);
  if (!sheet.open) return { status: "error", message: "L'appel n'est pas encore ouvert pour cette séance." };

  const parsed = MarksSchema.safeParse(JSON.parse(String(formData.get("marks") ?? "[]")));
  if (!parsed.success) return { status: "error", message: "Feuille d'appel invalide." };
  const allowed = new Set(sheet.students.map((st) => st.id));
  const marks = parsed.data.filter((m) => allowed.has(m.studentId));
  const { slot } = sheet;

  await transaction(async (tx) => {
    let rollCallId = slot.rollCallId;
    if (rollCallId) {
      await tx.update(s.rollCall).set({ validatedAt: new Date(), validatedBy: v.staffId }).where(eq(s.rollCall.id, rollCallId));
    } else {
      rollCallId = randomUUID();
      await tx.insert(s.rollCall).values({ id: rollCallId, seanceId, day, validatedBy: v.staffId });
    }

    const ids = sheet.students.map((st) => st.id);
    const existing = await tx.select().from(s.absence).where(and(inArray(s.absence.studentId, ids), eq(s.absence.day, day)));
    const toEntry = (a: typeof s.absence.$inferSelect): AbsenceEntry => ({
      id: a.id, studentId: a.studentId, kind: a.kind, origin: a.origin, rollCallId: a.rollCallId ?? undefined,
      start: `${a.day}T${a.startsAt}`, end: `${a.day}T${a.endsAt}`, status: a.status, minutesLate: a.minutesLate ?? undefined,
    });
    const result = applyRollCall(existing.map(toEntry), { rollCallId, start: `${day}T${slot.startsAt}`, end: `${day}T${slot.endsAt}` }, marks, randomUUID);

    // Les entrées de cet appel sont remplacées ; on garde le statut déjà décidé si l'élève reste absent ou en retard.
    const before = new Map(existing.filter((a) => a.rollCallId === rollCallId).map((a) => [`${a.studentId}|${a.kind}`, a]));
    if (result.removed.length) await tx.delete(s.absence).where(inArray(s.absence.id, result.removed.map((e) => e.id)));
    if (result.created.length) {
      await tx.insert(s.absence).values(
        result.created.map((e) => {
          const prev = before.get(`${e.studentId}|${e.kind}`);
          return {
            id: e.id, studentId: e.studentId, kind: e.kind, origin: "appel" as const, rollCallId, day,
            startsAt: slot.startsAt, endsAt: slot.endsAt, minutesLate: e.minutesLate ?? null,
            status: prev?.status ?? e.status, reason: prev?.reason ?? null, createdBy: v.userId,
          };
        }),
      );
    }
    await audit(tx, v, slot.rollCallId ? "rollcall.update" : "rollcall.validate", "seance", seanceId, {
      day, absents: result.created.filter((e) => e.kind === "absence").length, retards: result.created.filter((e) => e.kind === "retard").length,
    });
  });

  redirect(`/appel/${seanceId}?date=${day}&ok=1`);
}

const DecisionSchema = z.object({
  studentId: z.uuid(),
  day: z.string().refine(isIsoDay),
  kind: z.enum(["absence", "retard"]),
  status: z.enum(["justifiee", "refusee", "non_justifiee"]),
  reason: z.string().trim().max(200).optional(),
  back: z.string().regex(/^\/(accueil|absences)(\?|$)/).optional(),
});

/** Justifier, refuser ou rouvrir les absences (ou retards) d'un élève sur une journée. */
export async function decideAbsences(formData: FormData) {
  const v = await getViewer();
  if (!manageAttendance(v)) redirect("/accueil?refus=1");
  const d = DecisionSchema.parse(Object.fromEntries(formData));
  await transaction(async (tx) => {
    const set: Partial<typeof s.absence.$inferInsert> = { status: d.status, decidedAt: new Date(), decidedBy: v.userId };
    if (d.reason) set.reason = d.reason;
    await tx.update(s.absence).set(set).where(and(eq(s.absence.studentId, d.studentId), eq(s.absence.day, d.day), eq(s.absence.kind, d.kind)));
    await audit(tx, v, `absence.${d.status}`, "student", d.studentId, { day: d.day, kind: d.kind, reason: d.reason });
  });
  redirect(d.back ?? "/absences");
}
