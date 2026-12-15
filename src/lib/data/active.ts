import { and, gt, isNull, lte, or, sql, type AnyColumn, type SQL } from "drizzle-orm";

/**
 * Inscriptions et appartenances aux groupes : actives du `starts_on` inclus au `ends_on` exclu.
 * Un changement de classe au 05/01 clôt l'ancienne inscription au 05/01 et ouvre la nouvelle le même jour.
 */
export function activeOn(t: { startsOn: AnyColumn; endsOn: AnyColumn }, day: string | SQL): SQL {
  return and(lte(t.startsOn, day), or(isNull(t.endsOn), gt(t.endsOn, day)))!;
}

/** Même règle en SQL brut, pour un alias de table (`e`, `gm`) et une date (valeur ou colonne). */
export function activeSql(alias: string, day: string | SQL): SQL {
  const a = sql.raw(alias);
  return sql`(${a}.starts_on <= ${day} and (${a}.ends_on is null or ${a}.ends_on > ${day}))`;
}
