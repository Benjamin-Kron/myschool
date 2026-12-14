/**
 * Matrice d'accès par profil et niveau de confidentialité (master data §9).
 * Le profil ne suffit pas : le lien avec l'élève (ses classes, ses enfants, lui-même)
 * est vérifié dans la couche d'accès aux données.
 */
import type { Role } from "@/db/schema";

export type Level = "courant" | "pedagogique" | "vie_scolaire" | "sante_alerte" | "sante" | "restreint" | "financier";

const MATRIX: Record<Level, Role[]> = {
  courant: ["admin", "professeur", "comptabilite", "parent", "eleve"],
  pedagogique: ["admin", "professeur", "parent", "eleve"],
  vie_scolaire: ["admin"],
  sante_alerte: ["admin", "professeur"],
  sante: ["admin"],
  restreint: ["admin"],
  financier: ["admin", "comptabilite"],
};

export function can(role: Role, level: Level): boolean {
  return MATRIX[level].includes(role);
}

/** Profils qui consultent les élèves de tout l'établissement. */
export function seesWholeSchool(role: Role): boolean {
  return role === "admin" || role === "comptabilite";
}

/** Lectures journalisées (audit) : santé, vie scolaire détaillée, restreint. */
export function isAudited(level: Level): boolean {
  return level === "sante" || level === "restreint" || level === "vie_scolaire";
}

export const ROLE_LABEL: Record<Role, string> = {
  admin: "Administration · CPE",
  professeur: "Professeur",
  eleve: "Élève",
  parent: "Parent",
  comptabilite: "Comptabilité",
};
