/** Formats d'affichage (fr), fuseau de l'établissement. */
const TZ = "Europe/Sofia";

export function today(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
}

export function fmtDate(isoDate: string | null | undefined): string {
  if (!isoDate) return "—";
  const [y, m, d] = isoDate.slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
}

export function fmtDateTime(d: Date | string): string {
  return new Intl.DateTimeFormat("fr-FR", { timeZone: TZ, dateStyle: "short", timeStyle: "short" }).format(new Date(d));
}

export function age(birthDate: string, on = today()): number {
  const [by, bm, bd] = birthDate.split("-").map(Number);
  const [y, m, d] = on.split("-").map(Number);
  return y - by - (m < bm || (m === bm && d < bd) ? 1 : 0);
}

export const REGIME: Record<string, string> = { externe: "Externe", demi_pensionnaire: "Demi-pensionnaire", interne: "Interne" };
export const EXIT: Record<string, string> = { aucune: "Non autorisé", fin_des_cours: "Après le dernier cours", libre: "Libre (hors cours)" };
export const RELATION: Record<string, string> = { mere: "Mère", pere: "Père", tuteur: "Tuteur", beau_parent: "Beau-parent", grand_parent: "Grand-parent", educateur: "Éducateur", autre: "Autre" };
export const RESIDENCE: Record<string, string> = { principale: "Résidence principale", alternee: "Résidence alternée", aucune: "Pas de résidence" };
export const CONSENT: Record<string, string> = { droit_image: "Droit à l'image", sorties_scolaires: "Sorties scolaires", transport: "Transport", soins_urgence: "Soins d'urgence", sms: "Communication par SMS" };
export const GROUP_KIND: Record<string, string> = { lv2: "LV2", option: "Option", specialite: "Spécialité", soutien: "Soutien", club: "Club", garderie: "Garderie", composante_parcours: "Parcours" };
