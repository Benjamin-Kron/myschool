"use server";
/**
 * Lecture du détail santé : action explicite (« afficher »), réservée à la direction et à
 * l'infirmerie, journalisée à chaque fois. Le détail n'est jamais rendu sans cette action.
 */
import { and, eq, isNull } from "drizzle-orm";
import * as s from "@/db/schema";
import { audit, getViewer } from "@/lib/dal";
import { transaction } from "@/db/client";
import { unseal } from "@/lib/crypto";
import { can, seesWholeSchool } from "@/lib/rules/access";

export type HealthDetails = {
  bloodGroup: string | null;
  doctor: string;
  hospital: string;
  insurance: string;
  vaccinesUpToDate: boolean;
  allergies: { substance: string; severity: string; action: string }[];
  treatments: { drug: string; dosage: string; schedule: string }[];
  notes: string;
};

export type HealthRevealState =
  | { status: "idle" }
  | { status: "denied" }
  | { status: "empty" }
  | { status: "ok"; details: HealthDetails; plans: { kind: string; details: Record<string, string> | null }[]; at: string };

export async function revealHealth(studentId: string, _prev: HealthRevealState): Promise<HealthRevealState> {
  const v = await getViewer();
  if (!can(v.role, "sante") || !seesWholeSchool(v.role)) return { status: "denied" };
  return transaction(async (tx) => {
    const [h] = await tx.select().from(s.healthRecord).where(eq(s.healthRecord.studentId, studentId));
    const plans = await tx
      .select({ kind: s.supportPlan.kind, detailsEnc: s.supportPlan.detailsEnc })
      .from(s.supportPlan)
      .where(and(eq(s.supportPlan.studentId, studentId), isNull(s.supportPlan.endsOn)));
    await audit(tx, v, "health.read", "student", studentId, { plans: plans.length, record: !!h });
    if (!h && !plans.length) return { status: "empty" };
    return {
      status: "ok",
      details: h ? unseal<HealthDetails>(h.detailsEnc) : { bloodGroup: null, doctor: "—", hospital: "—", insurance: "—", vaccinesUpToDate: true, allergies: [], treatments: [], notes: "" },
      plans: plans.map((p) => ({ kind: p.kind, details: p.detailsEnc ? unseal<Record<string, string>>(p.detailsEnc) : null })),
      at: new Date().toISOString(),
    };
  });
}
