/** Service des enseignants et remplacements (brief §4 Professeurs). */

export type Teacher = { id: string; subjects: string[]; maxHours: number | null };
export type Assignment = { staffId: string; weeklyHours: number };

export function serviceHours(staffId: string, assignments: Assignment[]): number {
  return assignments.filter((a) => a.staffId === staffId).reduce((n, a) => n + a.weeklyHours, 0);
}

/** Dépassement du service maximum (15, 18 ou 20 h selon le statut). */
export function serviceOverload(t: Teacher, assignments: Assignment[]) {
  const hours = serviceHours(t.id, assignments);
  return { hours, max: t.maxHours, over: t.maxHours !== null && hours > t.maxHours };
}

export type BusySlot = { staffId: string; start: string; end: string };

/** Remplaçants proposés : même matière, libres sur le créneau, hors professeur absent ; les moins chargés d'abord. */
export function proposeSubstitutes(
  absentId: string,
  subject: string,
  slot: { start: string; end: string },
  teachers: Teacher[],
  busy: BusySlot[],
  assignments: Assignment[] = [],
): Teacher[] {
  return teachers
    .filter((t) => t.id !== absentId && t.subjects.includes(subject))
    .filter((t) => !busy.some((b) => b.staffId === t.id && b.start < slot.end && slot.start < b.end))
    .sort((a, b) => serviceHours(a.id, assignments) - serviceHours(b.id, assignments));
}
