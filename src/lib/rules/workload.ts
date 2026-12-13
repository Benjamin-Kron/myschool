/** Alerte de charge : à partir de N devoirs le même jour pour une classe, toutes matières confondues. */
export type Homework = { classId: string; dueDate: string; subject: string };

export function workloadAlerts(homeworks: Homework[], threshold: number) {
  const counts = new Map<string, Homework[]>();
  for (const h of homeworks) {
    const k = `${h.classId}|${h.dueDate}`;
    counts.set(k, [...(counts.get(k) ?? []), h]);
  }
  return [...counts.entries()]
    .filter(([, list]) => list.length >= threshold)
    .map(([k, list]) => {
      const [classId, dueDate] = k.split("|");
      return { classId, dueDate, count: list.length, subjects: list.map((h) => h.subject) };
    });
}

/** Ajouter ce devoir déclencherait-il l'alerte ? (avertissement au professeur avant enregistrement) */
export function wouldOverload(homeworks: Homework[], next: Homework, threshold: number): boolean {
  return homeworks.filter((h) => h.classId === next.classId && h.dueDate === next.dueDate).length + 1 >= threshold;
}
