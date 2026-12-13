/** Moyennes et conversions (brief §4 Évaluation, master data §6). */

export type ResultStatus = "note" | "absent" | "dispense" | "non_rendu" | "non_evalue";
export type ResultInput = { value: number | null; outOf: number; coefficient: number; status: ResultStatus };

/** Moyenne pondérée sur 20 ; seules les évaluations notées comptent. `null` si rien à moyenner. */
export function weightedAverage(results: ResultInput[]): number | null {
  let num = 0;
  let den = 0;
  for (const r of results) {
    if (r.status !== "note" || r.value === null || r.outOf <= 0 || r.coefficient <= 0) continue;
    if (r.value < 0 || r.value > r.outOf) throw new RangeError(`Note ${r.value} hors barème /${r.outOf}`);
    num += (r.value / r.outOf) * 20 * r.coefficient;
    den += r.coefficient;
  }
  return den === 0 ? null : Math.round((num / den) * 100) / 100;
}

/**
 * Note BI indicative (1–7) à partir d'une moyenne sur 20, avec la table paramétrable de l'établissement
 * (seuils minimum par note). Sert aux statistiques uniquement : ne remplace jamais la note officielle.
 */
export function indicativeBiGrade(avg20: number, minimumByGrade: Record<string, number>): number {
  let grade = 1;
  for (const [g, min] of Object.entries(minimumByGrade)) {
    const n = Number(g);
    if (avg20 >= min && n > grade) grade = n;
  }
  return grade;
}

export type BulletinState = "provisoire" | "valide" | "publie";
export type Bulletin = { version: number; state: BulletinState };

/** Transitions : provisoire → validé → publié. Un bulletin publié est figé. */
export function advanceBulletin(b: Bulletin): Bulletin {
  if (b.state === "provisoire") return { ...b, state: "valide" };
  if (b.state === "valide") return { ...b, state: "publie" };
  throw new Error("Bulletin publié : figé. Créer une nouvelle version pour corriger.");
}

/** Correction d'un bulletin publié : nouvelle version provisoire, la précédente est conservée. */
export function correctBulletin(history: Bulletin[]): Bulletin[] {
  const last = history.at(-1);
  if (!last) throw new Error("Aucun bulletin");
  if (last.state !== "publie") throw new Error("Seul un bulletin publié se corrige par nouvelle version.");
  return [...history, { version: last.version + 1, state: "provisoire" }];
}
