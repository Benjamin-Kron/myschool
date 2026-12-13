/**
 * Matrice d'accès par rôle et niveau de confidentialité (master data §9).
 * Le rôle ne suffit pas : le lien avec l'élève est vérifié dans la couche d'accès aux données.
 */
import type { Role } from "@/db/schema";

export type Level = "courant" | "pedagogique" | "vie_scolaire" | "sante_alerte" | "sante" | "restreint" | "financier";

const MATRIX: Record<Level, Role[]> = {
  courant: ["direction", "vie_scolaire", "infirmerie", "professeur", "comptabilite", "parent", "eleve"],
  pedagogique: ["direction", "vie_scolaire", "professeur", "parent", "eleve"],
  vie_scolaire: ["direction", "vie_scolaire"],
  sante_alerte: ["direction", "vie_scolaire", "infirmerie", "professeur"],
  sante: ["direction", "infirmerie"],
  restreint: ["direction"],
  financier: ["direction", "comptabilite"],
};

export function can(role: Role, level: Level): boolean {
  return MATRIX[level].includes(role);
}

/** Rôles qui consultent des listes d'élèves de tout l'établissement. */
export function seesWholeSchool(role: Role): boolean {
  return ["direction", "vie_scolaire", "infirmerie", "comptabilite"].includes(role);
}

/** Lectures journalisées (audit) : santé, vie scolaire détaillée, restreint. */
export function isAudited(level: Level): boolean {
  return level === "sante" || level === "restreint" || level === "vie_scolaire";
}

export const ROLE_LABEL: Record<Role, string> = {
  direction: "Direction",
  vie_scolaire: "Vie scolaire",
  infirmerie: "Infirmerie",
  professeur: "Professeur",
  parent: "Parent",
  eleve: "Élève",
  comptabilite: "Comptabilité",
};
