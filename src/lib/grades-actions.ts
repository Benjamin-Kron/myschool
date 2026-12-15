"use server";
/**
 * Notes et bulletins d'un élève (administration · CPE).
 * Une note modifiée change aussitôt les moyennes du bulletin provisoire ; un bulletin validé ou publié
 * reste figé et signale l'écart : on le rouvre (validé) ou on le corrige par une nouvelle version (publié).
 */
import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import * as s from "@/db/schema";
import { rows, transaction } from "@/db/client";
import { audit, getViewer, requireRole } from "@/lib/dal";
import { COUNCIL_OPINIONS, computeBulletin, listPeriods } from "@/lib/data/grades";
import { advanceBulletin, correctBulletin } from "@/lib/rules/grades";

const url = (studentId: string, tab: string, period: string, q = "") => `/eleves/${studentId}?onglet=${tab}&periode=${period}${q ? `&${q}` : ""}`;
function fail(studentId: string, tab: string, period: string, msg: string): never {
  redirect(url(studentId, tab, period, `erreur=${encodeURIComponent(msg)}`));
}

const ResultSchema = z.object({
  studentId: z.uuid(),
  evaluationId: z.uuid(),
  period: z.string().max(8),
  status: z.enum(s.resultStatusEnum.enumValues),
  value: z.string().trim().max(8),
  comment: z.string().trim().max(200).optional(),
});

export async function saveResult(formData: FormData) {
  const v = await getViewer();
  requireRole(v, ["admin"]);
  const d = ResultSchema.parse({
    studentId: formData.get("studentId"), evaluationId: formData.get("evaluationId"), period: formData.get("period"),
    status: formData.get("status"), value: formData.get("value") ?? "", comment: formData.get("comment") || undefined,
  });

  await transaction(async (tx) => {
    const [ev] = await tx
      .select({ id: s.evaluation.id, outOf: s.evaluation.outOf, day: s.evaluation.day, title: s.evaluation.title, subject: s.teaching.subject, classId: s.teaching.classId, groupId: s.teaching.groupId })
      .from(s.evaluation)
      .innerJoin(s.teaching, eq(s.teaching.id, s.evaluation.teachingId))
      .where(eq(s.evaluation.id, d.evaluationId));
    if (!ev) fail(d.studentId, "notes", d.period, "Évaluation inconnue.");
    const [prev] = await tx.select().from(s.result).where(and(eq(s.result.evaluationId, ev.id), eq(s.result.studentId, d.studentId)));
    if (!prev) {
      // Sans note existante : l'élève doit suivre cet enseignement à la date de l'évaluation.
      const ok = await rows<{ ok: number }>(tx.execute(sql`select 1 as ok where exists (
          select 1 from enrollment e where e.student_id = ${d.studentId} and e.class_id = ${ev.classId} and e.starts_on <= ${ev.day} and (e.ends_on is null or e.ends_on > ${ev.day})
        ) or exists (
          select 1 from group_membership gm where gm.student_id = ${d.studentId} and gm.group_id = ${ev.groupId} and gm.starts_on <= ${ev.day} and (gm.ends_on is null or gm.ends_on > ${ev.day})
        )`));
      if (!ok.length) fail(d.studentId, "notes", d.period, "L'élève ne suivait pas cet enseignement à cette date.");
    }

    let value: number | null = null;
    if (d.status === "note") {
      value = Number(d.value.replace(",", "."));
      if (d.value === "" || !Number.isFinite(value)) fail(d.studentId, "notes", d.period, "Saisissez une note, ou choisissez un autre statut (absent, dispensé…).");
      if (value < 0 || value > ev.outOf) fail(d.studentId, "notes", d.period, `La note doit être comprise entre 0 et ${ev.outOf}.`);
      value = Math.round(value * 100) / 100;
    }
    const now = new Date();
    if (prev) {
      if (prev.value === value && prev.status === d.status && (prev.comment ?? undefined) === d.comment) return;
      await tx.update(s.result).set({ value, status: d.status, comment: d.comment ?? null, updatedAt: now, updatedBy: v.userId }).where(eq(s.result.id, prev.id));
    } else {
      await tx.insert(s.result).values({ id: randomUUID(), evaluationId: ev.id, studentId: d.studentId, value, status: d.status, comment: d.comment ?? null, updatedAt: now, updatedBy: v.userId });
    }
    await audit(tx, v, "note.modifiee", "student", d.studentId, {
      evaluation: `${ev.subject} · ${ev.title} (${ev.day})`, avant: prev ? (prev.status === "note" ? prev.value : prev.status) : null, apres: d.status === "note" ? value : d.status,
    });
  });
  redirect(url(d.studentId, "notes", d.period, `ok=note#ev-${d.evaluationId}`));
}

/* ------------------------------------------------------------------ */
/* Bulletins                                                           */
/* ------------------------------------------------------------------ */

const BulletinSchema = z.object({
  studentId: z.uuid(),
  period: z.string().max(8),
  intent: z.enum(["enregistrer", "valider", "rouvrir", "publier", "corriger"]),
  councilOpinion: z.string().trim().max(60).optional(),
  comment: z.string().trim().max(1000).optional(),
});

export async function saveBulletin(formData: FormData) {
  const v = await getViewer();
  requireRole(v, ["admin"]);
  const d = BulletinSchema.parse({
    studentId: formData.get("studentId"), period: formData.get("period"), intent: formData.get("intent"),
    councilOpinion: formData.get("councilOpinion") || undefined, comment: formData.get("comment") ?? undefined,
  });
  if (d.councilOpinion && !COUNCIL_OPINIONS.includes(d.councilOpinion)) fail(d.studentId, "bulletins", d.period, "Avis du conseil inconnu.");
  const period = (await listPeriods()).find((p) => p.code === d.period);
  if (!period) fail(d.studentId, "bulletins", d.period, "Période inconnue.");

  // Appréciations par matière (champs appr_<n> + subj_<n>).
  const appreciations: { subject: string; text: string }[] = [];
  for (const [k, val] of formData.entries()) {
    const m = /^subj_(\d+)$/.exec(k);
    if (!m) continue;
    const text = String(formData.get(`appr_${m[1]}`) ?? "").trim().slice(0, 600);
    appreciations.push({ subject: String(val).slice(0, 80), text });
  }

  const msg = await transaction(async (tx) => {
    const [card] = await tx.select().from(s.reportCard).where(and(eq(s.reportCard.studentId, d.studentId), eq(s.reportCard.periodId, period.id))).orderBy(desc(s.reportCard.version)).limit(1);
    const state = card?.state ?? "provisoire";
    const ensureDraft = async () => {
      if (card) return card;
      const [c] = await tx.insert(s.reportCard).values({ id: randomUUID(), studentId: d.studentId, periodId: period.id, version: 1, state: "provisoire", updatedBy: v.userId }).returning();
      return c;
    };

    if (d.intent === "enregistrer" || d.intent === "valider") {
      if (state !== "provisoire") fail(d.studentId, "bulletins", d.period, "Ce bulletin est figé : rouvrez-le ou corrigez-le d'abord.");
      const draft = await ensureDraft();
      for (const a of appreciations) {
        if (a.text) {
          await tx
            .insert(s.appreciation)
            .values({ id: randomUUID(), studentId: d.studentId, periodId: period.id, subject: a.subject, text: a.text, updatedBy: v.userId })
            .onConflictDoUpdate({ target: [s.appreciation.studentId, s.appreciation.periodId, s.appreciation.subject], set: { text: a.text, updatedAt: new Date(), updatedBy: v.userId } });
        } else {
          await tx.delete(s.appreciation).where(and(eq(s.appreciation.studentId, d.studentId), eq(s.appreciation.periodId, period.id), eq(s.appreciation.subject, a.subject)));
        }
      }
      await tx.update(s.reportCard).set({ councilOpinion: d.councilOpinion ?? null, comment: d.comment || null, updatedBy: v.userId }).where(eq(s.reportCard.id, draft.id));
      await audit(tx, v, "bulletin.enregistre", "student", d.studentId, { periode: period.code, version: draft.version });
      return d.intent === "valider" ? `valider:${draft.id}:${draft.version}` : "enregistre";
    }
    if (!card) fail(d.studentId, "bulletins", d.period, "Aucun bulletin à faire avancer.");
    if (d.intent === "rouvrir") {
      if (card.state !== "valide") fail(d.studentId, "bulletins", d.period, "Seul un bulletin validé (non publié) peut être rouvert.");
      await tx.update(s.reportCard).set({ state: "provisoire", snapshot: null, validatedAt: null, updatedBy: v.userId }).where(eq(s.reportCard.id, card.id));
      await audit(tx, v, "bulletin.rouvert", "student", d.studentId, { periode: period.code, version: card.version });
      return "rouvert";
    }
    if (d.intent === "publier") {
      if (card.state !== "valide") fail(d.studentId, "bulletins", d.period, "Validez le bulletin avant de le publier.");
      advanceBulletin({ version: card.version, state: "valide" });
      await tx.update(s.reportCard).set({ state: "publie", publishedAt: new Date(), updatedBy: v.userId }).where(eq(s.reportCard.id, card.id));
      await audit(tx, v, "bulletin.publie", "student", d.studentId, { periode: period.code, version: card.version });
      return "publie";
    }
    // Corriger un bulletin publié : nouvelle version provisoire, la précédente reste consultable.
    if (card.state !== "publie") fail(d.studentId, "bulletins", d.period, "Seul un bulletin publié se corrige par une nouvelle version.");
    const [next] = correctBulletin([{ version: card.version, state: "publie" }]).slice(-1);
    await tx.insert(s.reportCard).values({ id: randomUUID(), studentId: d.studentId, periodId: period.id, version: next.version, state: "provisoire", councilOpinion: card.councilOpinion, comment: card.comment, updatedBy: v.userId });
    await audit(tx, v, "bulletin.correction", "student", d.studentId, { periode: period.code, version: next.version });
    return "correction";
  });
  if (msg.startsWith("valider:")) {
    // Validation : le contenu (notes, appréciations, avis) est calculé puis figé tel quel.
    const [, cardId, version] = msg.split(":");
    const snapshot = await computeBulletin(d.studentId, period, { councilOpinion: d.councilOpinion ?? null, comment: d.comment || null });
    await transaction(async (tx) => {
      const next = advanceBulletin({ version: Number(version), state: "provisoire" });
      const done = await tx
        .update(s.reportCard)
        .set({ state: next.state, snapshot, validatedAt: new Date(), updatedBy: v.userId })
        .where(and(eq(s.reportCard.id, cardId), eq(s.reportCard.state, "provisoire")))
        .returning({ id: s.reportCard.id });
      if (!done.length) fail(d.studentId, "bulletins", d.period, "Le bulletin a changé entre-temps : rechargez la page.");
      await audit(tx, v, "bulletin.valide", "student", d.studentId, { periode: period.code, version: Number(version), moyenne: snapshot.general });
    });
    redirect(url(d.studentId, "bulletins", d.period, "ok=valide"));
  }
  redirect(url(d.studentId, "bulletins", d.period, `ok=${msg}`));
}
