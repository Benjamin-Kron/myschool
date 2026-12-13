/**
 * Données de démonstration : emploi du temps hebdomadaire, puis appels, absences et retards
 * des trois dernières semaines jusqu'au jour de classe courant.
 * L'emploi du temps est déterministe ; l'historique dépend de la date du jour (graine = date).
 */
import { addDays, isSchoolDay, lastSchoolDay, nowTime, today, weekday, zoned } from "../lib/calendar";
import type { Db } from "./client";
import * as s from "./schema";

type Rng = {
  next: () => number;
  int: (min: number, max: number) => number;
  pick: <T>(arr: readonly T[]) => T;
  chance: (p: number) => boolean;
  uuid: () => string;
};

export type TimetableInput = {
  classes: { id: string; primary: boolean; room: string | null }[];
  teachings: { classId: string; staffId: string; subject: string; weeklyHours: number }[];
  enrollments: { studentId: string; classId: string }[];
  personaTeacherId?: string;
};

/** Créneaux du second degré (comme le prototype : 8h → 12h, 14h → 17h ; mercredi matin seulement). */
export const SECONDARY_SLOTS = [
  ["08:00", "09:00"], ["09:00", "10:00"], ["10:00", "11:00"], ["11:00", "12:00"],
  ["14:00", "15:00"], ["15:00", "16:00"], ["16:00", "17:00"],
] as const;
const PRIMARY_HALF_DAYS = [["08:30", "11:30"], ["13:30", "16:30"]] as const;
const PRIMARY_SPECIALIST_SLOTS = [["08:30", "09:30"], ["09:30", "10:30"], ["10:30", "11:30"], ["13:30", "14:30"], ["14:30", "15:30"], ["15:30", "16:30"]] as const;

const isOpen = (day: number, start: string) => !(day === 3 && start >= "12:00");

async function insertMany(db: Db, table: Parameters<Db["insert"]>[0], rows: Record<string, unknown>[]) {
  for (let i = 0; i < rows.length; i += 400) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await db.insert(table).values(rows.slice(i, i + 400) as any);
  }
}

type SeanceRow = typeof s.seance.$inferInsert & { id: string };

export function buildTimetable(r: Rng, input: TimetableInput): SeanceRow[] {
  const out: SeanceRow[] = [];
  const busyTeacher = new Set<string>();
  const roomOf = new Map(input.classes.map((c) => [c.id, c.room]));
  const key = (who: string, day: number, start: string) => `${who}|${day}|${start}`;

  for (const cls of input.classes) {
    const teach = input.teachings.filter((t) => t.classId === cls.id);
    if (cls.primary) {
      const pe = teach.find((t) => t.subject === "Polyvalent");
      if (pe) {
        for (let day = 1; day <= 5; day++) {
          for (const [start, end] of PRIMARY_HALF_DAYS) {
            if (!isOpen(day, start)) continue;
            out.push({ id: r.uuid(), classId: cls.id, staffId: pe.staffId, subject: "Classe", weekday: day, startsAt: start, endsAt: end, room: roomOf.get(cls.id) ?? null });
          }
        }
      }
      // Spécialistes de langue : pas d'appel (le professeur des écoles fait l'appel de la demi-journée).
      const busyClass = new Set<string>();
      for (const t of teach.filter((x) => x.subject !== "Polyvalent")) {
        for (let h = 0; h < t.weeklyHours; h++) {
          const options: [number, string, string][] = [];
          for (let day = 1; day <= 5; day++) {
            for (const [start, end] of PRIMARY_SPECIALIST_SLOTS) {
              if (!isOpen(day, start) || busyClass.has(`${day}|${start}`) || busyTeacher.has(key(t.staffId, day, start))) continue;
              options.push([day, start, end]);
            }
          }
          if (!options.length) continue;
          const [day, start, end] = r.pick(options);
          busyClass.add(`${day}|${start}`);
          busyTeacher.add(key(t.staffId, day, start));
          out.push({ id: r.uuid(), classId: cls.id, staffId: t.staffId, subject: t.subject, weekday: day, startsAt: start, endsAt: end, room: roomOf.get(cls.id) ?? null, takesRollCall: false });
        }
      }
      continue;
    }

    // Second degré : une séance par heure, sans conflit de professeur, une matière au plus une fois par jour si possible.
    const units = teach.flatMap((t) => Array.from({ length: t.weeklyHours }, () => t));
    units.sort((a, b) => b.weeklyHours - a.weeklyHours);
    const busyClass = new Set<string>();
    const subjectDays = new Map<string, number>();
    for (const t of units) {
      let placed = false;
      for (const strict of [true, false]) {
        const options: [number, string, string][] = [];
        for (let day = 1; day <= 5; day++) {
          for (const [start, end] of SECONDARY_SLOTS) {
            if (!isOpen(day, start) || busyClass.has(`${day}|${start}`) || busyTeacher.has(key(t.staffId, day, start))) continue;
            if (strict && (subjectDays.get(`${t.subject}|${day}`) ?? 0) >= 1) continue;
            options.push([day, start, end]);
          }
        }
        if (!options.length) continue;
        const [day, start, end] = r.pick(options);
        busyClass.add(`${day}|${start}`);
        busyTeacher.add(key(t.staffId, day, start));
        subjectDays.set(`${t.subject}|${day}`, (subjectDays.get(`${t.subject}|${day}`) ?? 0) + 1);
        const room = t.subject === "EPS" ? "Gymnase" : ["SVT", "Physique-chimie"].includes(t.subject) ? `Labo ${r.int(1, 3)}` : (roomOf.get(cls.id) ?? null);
        out.push({ id: r.uuid(), classId: cls.id, staffId: t.staffId, subject: t.subject, weekday: day, startsAt: start, endsAt: end, room });
        placed = true;
        break;
      }
      if (!placed) throw new Error(`Emploi du temps : impossible de placer ${t.subject}`);
    }
  }
  return out;
}

const dateSeed = (day: string) => Number(day.replaceAll("-", "")) % 2147483647;

export async function seedTimetableAndAttendance(db: Db, r: Rng, mkRng: (seed: number) => Rng, input: TimetableInput) {
  const seances = buildTimetable(r, input);
  await insertMany(db, s.seance, seances);

  // Historique relatif à la date du jour : déterministe pour une même date.
  const todayIso = today();
  const refDay = lastSchoolDay(todayIso);
  const refNow = refDay === todayIso ? nowTime() : "23:59";
  const h = mkRng(dateSeed(refDay));

  const days: string[] = [];
  for (let d = addDays(refDay, -21); d <= refDay; d = addDays(d, 1)) {
    if (isSchoolDay(d) && d >= "2026-09-01") days.push(d);
  }

  const byClass = new Map<string, string[]>();
  for (const e of input.enrollments) byClass.set(e.classId, [...(byClass.get(e.classId) ?? []), e.studentId]);
  const teacherIds = Array.from(new Set(seances.map((x) => x.staffId))).filter((id) => id !== input.personaTeacherId);
  // Quelques élèves souvent absents sans justificatif (pour le seuil de signalement).
  const chronic = new Set(Array.from({ length: 6 }, () => h.pick(input.enrollments).studentId));

  const rollCalls: Record<string, unknown>[] = [];
  const absences: Record<string, unknown>[] = [];
  const teacherAbsences: Record<string, unknown>[] = [];

  for (const day of days) {
    const isRef = day === refDay;
    const now = isRef ? refNow : "23:59";
    const age = days.length - 1 - days.indexOf(day); // jours ouvrés écoulés depuis

    // Professeurs absents.
    const absentTeachers = new Set<string>();
    for (let k = 0; k < (isRef ? 2 : h.int(0, 1)); k++) absentTeachers.add(h.pick(teacherIds));
    for (const id of absentTeachers) teacherAbsences.push({ id: h.uuid(), staffId: id, day, reason: h.pick(["Maladie", "Formation", "Stage avec une classe", "Raison familiale"]) });

    // Élèves absents (journée ou matinée) et en retard.
    type DayState = { span: "jour" | "matin"; status: (typeof s.absenceStatusEnum.enumValues)[number]; parent: boolean; reason: string | null };
    const absent = new Map<string, DayState>();
    const late = new Map<string, number>();
    for (const { studentId } of input.enrollments) {
      const p = chronic.has(studentId) ? 0.3 : 0.025;
      if (h.chance(p)) {
        const parent = !chronic.has(studentId) && h.chance(0.35);
        let status: DayState["status"];
        if (chronic.has(studentId)) status = h.chance(0.85) ? "non_justifiee" : "justifiee";
        else if (parent) status = age >= 2 && h.chance(0.8) ? "justifiee" : "en_attente_justificatif";
        else if (age >= 3) status = h.pick(["justifiee", "justifiee", "justifiee", "non_justifiee", "refusee"] as const);
        else status = "non_justifiee";
        const reason = status === "justifiee" || parent ? h.pick(["Maladie", "Rendez-vous médical", "Raison familiale", "Transport"]) : null;
        absent.set(studentId, { span: h.chance(0.2) ? "matin" : "jour", status, parent, reason });
        if (parent) {
          absences.push({ id: h.uuid(), studentId, kind: "absence", origin: "parent", day, startsAt: "08:00", endsAt: absent.get(studentId)!.span === "matin" ? "12:00" : "17:00", status, reason, createdAt: zoned(day, "07:40") });
        }
      } else if (h.chance(0.018)) {
        late.set(studentId, h.pick([5, 5, 10, 10, 15, 20, 25]));
      }
    }

    // Appels des séances passées.
    const wd = weekday(day);
    const todays = seances.filter((x) => x.weekday === wd && x.takesRollCall !== false);
    const firstOfClass = new Map<string, string>();
    for (const x of todays) if (!firstOfClass.has(x.classId) || x.startsAt < firstOfClass.get(x.classId)!) firstOfClass.set(x.classId, x.startsAt);
    const personaPast = todays.filter((x) => x.staffId === input.personaTeacherId && x.endsAt <= now).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    const personaLeftUndone = isRef && personaPast.length > 1 ? personaPast[personaPast.length - 1].id : null;

    for (const x of todays) {
      if (absentTeachers.has(x.staffId) || x.endsAt > now || x.id === personaLeftUndone) continue;
      if (!h.chance(isRef ? 0.85 : 0.97)) continue;
      const rcId = h.uuid();
      rollCalls.push({ id: rcId, seanceId: x.id, day, validatedAt: zoned(day, x.startsAt.replace(/:00$/, `:${String(h.int(2, 14)).padStart(2, "0")}`)), validatedBy: x.staffId });
      for (const studentId of byClass.get(x.classId) ?? []) {
        const a = absent.get(studentId);
        if (a && (a.span === "jour" || x.startsAt < "12:00")) {
          if (a.parent) continue; // déjà signalée : l'appel ne crée pas de doublon
          absences.push({ id: h.uuid(), studentId, kind: "absence", origin: "appel", rollCallId: rcId, day, startsAt: x.startsAt, endsAt: x.endsAt, status: a.status, reason: a.reason, createdAt: zoned(day, x.startsAt) });
        } else if (late.has(studentId) && firstOfClass.get(x.classId) === x.startsAt) {
          const justified = age >= 2 && h.chance(0.3);
          absences.push({ id: h.uuid(), studentId, kind: "retard", origin: "appel", rollCallId: rcId, day, startsAt: x.startsAt, endsAt: x.endsAt, minutesLate: late.get(studentId), status: justified ? "justifiee" : "non_justifiee", reason: justified ? "Transport" : null, createdAt: zoned(day, x.startsAt) });
        }
      }
    }
  }

  await insertMany(db, s.teacherAbsence, teacherAbsences);
  await insertMany(db, s.rollCall, rollCalls);
  await insertMany(db, s.absence, absences);
}
