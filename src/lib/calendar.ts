/** Dates et heures de l'établissement (Europe/Sofia). Jours au format AAAA-MM-JJ, heures « HH:MM ». */
import { today } from "./format";

export const TZ = "Europe/Sofia";
export { today };

/** Heure locale actuelle de l'établissement, « HH:MM ». */
export function nowTime(): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date());
}

const toUtc = (day: string) => {
  const [y, m, d] = day.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};
const fromUtc = (t: number) => new Date(t).toISOString().slice(0, 10);

export function addDays(day: string, n: number): string {
  return fromUtc(toUtc(day) + n * 86_400_000);
}

/** 1 = lundi … 7 = dimanche. */
export function weekday(day: string): number {
  const w = new Date(toUtc(day)).getUTCDay();
  return w === 0 ? 7 : w;
}

export function isSchoolDay(day: string): boolean {
  return weekday(day) <= 5;
}

/** Le jour lui-même s'il est ouvré, sinon le vendredi précédent. */
export function lastSchoolDay(day: string): string {
  const w = weekday(day);
  return w <= 5 ? day : addDays(day, 5 - w);
}

export function shiftSchoolDay(day: string, dir: 1 | -1): string {
  let d = addDays(day, dir);
  while (!isSchoolDay(d)) d = addDays(d, dir);
  return d;
}

export function mondayOf(day: string): string {
  return addDays(day, 1 - weekday(day));
}

export function isIsoDay(v: unknown): v is string {
  return typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(toUtc(v));
}

/** Instant UTC d'une heure locale de l'établissement (gère l'heure d'été). */
export function zoned(day: string, time: string): Date {
  const [h, mi] = time.split(":").map(Number);
  const guess = toUtc(day) + (h * 60 + mi) * 60_000;
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(guess));
  const get = (t: string) => Number(parts.find((p) => p.type === t)!.value);
  const asLocal = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"));
  return new Date(guess - (asLocal - guess));
}

const DAY_NAMES = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];
const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

export const WEEKDAY_SHORT = ["Lun", "Mar", "Mer", "Jeu", "Ven"];

/** « lundi 14 décembre » */
export function longDay(day: string): string {
  const [, m, d] = day.split("-").map(Number);
  return `${DAY_NAMES[weekday(day) - 1]} ${d}${d === 1 ? "er" : ""} ${MONTHS[m - 1]}`;
}

/** « 14/12 » */
export function shortDay(day: string): string {
  return `${day.slice(8, 10)}/${day.slice(5, 7)}`;
}

/** « 8h », « 13h30 » */
export function hourLabel(time: string): string {
  const [h, m] = time.split(":");
  return `${Number(h)}h${m === "00" ? "" : m}`;
}
