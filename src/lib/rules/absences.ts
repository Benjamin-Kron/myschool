/** Règles d'appel et d'absences (brief §4, master data §4). Fonctions pures, testées. */

export type PresenceState = "present" | "absent" | "retard" | "sortie" | "infirmerie" | "dispense";
export type AbsenceStatus = "non_justifiee" | "justifiee" | "en_attente_justificatif" | "refusee";
export type AbsenceOrigin = "appel" | "parent" | "vie_scolaire";

export type AbsenceEntry = {
  id: string;
  studentId: string;
  kind: "absence" | "retard";
  origin: AbsenceOrigin;
  /** Appel d'origine, si l'entrée vient d'un appel. */
  rollCallId?: string;
  /** Début et fin (ISO). */
  start: string;
  end: string;
  status: AbsenceStatus;
  minutesLate?: number;
};

export type Mark = { studentId: string; state: PresenceState; minutesLate?: number };
export type Slot = { rollCallId: string; start: string; end: string };

const overlaps = (a: { start: string; end: string }, b: { start: string; end: string }) =>
  a.start < b.end && b.start < a.end;

/**
 * Validation (ou revalidation) d'un appel : remplace les entrées créées par CE appel, sans doublon.
 * - Les absences signalées par un parent ou la vie scolaire sur le créneau ne sont pas dupliquées
 *   et gardent leur statut (en attente de justificatif).
 * - Un élève marqué présent à la revalidation voit son entrée d'appel retirée.
 */
export function applyRollCall(
  existing: AbsenceEntry[],
  slot: Slot,
  marks: Mark[],
  newId: () => string,
): { keep: AbsenceEntry[]; created: AbsenceEntry[]; removed: AbsenceEntry[] } {
  const removed = existing.filter((e) => e.origin === "appel" && e.rollCallId === slot.rollCallId);
  const keep = existing.filter((e) => !(e.origin === "appel" && e.rollCallId === slot.rollCallId));
  const created: AbsenceEntry[] = [];
  const seen = new Set<string>();

  for (const m of marks) {
    if (seen.has(m.studentId)) continue;
    seen.add(m.studentId);
    if (m.state === "absent") {
      const covered = keep.some((e) => e.studentId === m.studentId && e.kind === "absence" && overlaps(e, slot));
      if (covered) continue;
      created.push({ id: newId(), studentId: m.studentId, kind: "absence", origin: "appel", rollCallId: slot.rollCallId, start: slot.start, end: slot.end, status: "non_justifiee" });
    } else if (m.state === "retard") {
      created.push({ id: newId(), studentId: m.studentId, kind: "retard", origin: "appel", rollCallId: slot.rollCallId, start: slot.start, end: slot.end, status: "non_justifiee", minutesLate: m.minutesLate ?? 0 });
    }
  }
  return { keep, created, removed };
}

/** Une absence signalée par un parent reste en attente de justificatif : jamais validée automatiquement. */
export function parentReportedAbsence(input: Omit<AbsenceEntry, "origin" | "status" | "kind">): AbsenceEntry {
  return { ...input, kind: "absence", origin: "parent", status: "en_attente_justificatif" };
}

/** Demi-journée d'un instant ISO (matin avant 12 h 30 heure locale fournie). */
function halfDayKey(isoLocal: string): string {
  const [day, time = "00:00"] = isoLocal.split("T");
  return `${day}-${time < "12:30" ? "am" : "pm"}`;
}

/** Demi-journées non justifiées sur un mois (AAAA-MM). Les entrées en attente ne comptent pas encore. */
export function unjustifiedHalfDays(entries: AbsenceEntry[], studentId: string, month: string): number {
  const keys = new Set<string>();
  for (const e of entries) {
    if (e.studentId !== studentId || e.kind !== "absence" || e.status !== "non_justifiee") continue;
    if (!e.start.startsWith(month)) continue;
    keys.add(halfDayKey(e.start));
  }
  return keys.size;
}

export function reachesReportThreshold(halfDays: number, threshold: number): boolean {
  return threshold > 0 && halfDays >= threshold;
}

export type RollCallState = "fait" | "non_fait" | "en_cours" | "a_venir" | "prof_absent";

/** État d'un appel pour le tableau de bord vie scolaire. */
export function rollCallState(
  s: { start: string; end: string; validatedAt?: string | null; teacherAbsent?: boolean; substituteId?: string | null },
  now: string,
): RollCallState {
  if (s.teacherAbsent && !s.substituteId) return "prof_absent";
  if (s.validatedAt) return "fait";
  if (now < s.start) return "a_venir";
  if (now < s.end) return "en_cours";
  return "non_fait";
}
