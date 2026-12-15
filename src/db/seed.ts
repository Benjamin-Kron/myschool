/**
 * Données de démonstration, entièrement fictives et déterministes (même graine → mêmes identifiants),
 * pour que plusieurs instances en mémoire servent les mêmes liens.
 *
 * Un seul établissement pour l'instant : « Lycée international Les Tilleuls » (Sofia, réseau AEFE),
 * PS → Terminale, ~500 élèves, 22 classes, ~60 enseignants.
 */
import { seal } from "../lib/crypto";
import type { Db } from "./client";
import * as s from "./schema";
import { SPECIALITES, seedTimetableAndAttendance } from "./seed-attendance";
import { seedGrades } from "./seed-grades";

/* ---------- Aléatoire déterministe ---------- */

function rng(seed: number) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (min: number, max: number) => min + Math.floor(next() * (max - min + 1)),
    pick: <T>(arr: readonly T[]) => arr[Math.floor(next() * arr.length)],
    chance: (p: number) => next() < p,
    uuid: () => {
      const h = Array.from({ length: 32 }, () => Math.floor(next() * 16).toString(16));
      h[12] = "4";
      h[16] = ((parseInt(h[16], 16) & 0x3) | 0x8).toString(16);
      const x = h.join("");
      return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
    },
  };
}

/* ---------- Référentiels ---------- */

export const LEVELS = [
  ["PS", "Petite section", "maternelle"],
  ["MS", "Moyenne section", "maternelle"],
  ["GS", "Grande section", "maternelle"],
  ["CP", "CP", "elementaire"],
  ["CE1", "CE1", "elementaire"],
  ["CE2", "CE2", "elementaire"],
  ["CM1", "CM1", "elementaire"],
  ["CM2", "CM2", "elementaire"],
  ["6E", "6e", "college"],
  ["5E", "5e", "college"],
  ["4E", "4e", "college"],
  ["3E", "3e", "college"],
  ["2NDE", "2de", "lycee"],
  ["1RE", "1re", "lycee"],
  ["TLE", "Terminale", "lycee"],
] as const;

const FAMILY_NAMES = {
  fr: ["Martin", "Bernard", "Dubois", "Lefèvre", "Moreau", "Laurent", "Garnier", "Roux", "Fontaine", "Chevalier", "Morel", "Girard", "Lambert", "Bonnet", "Mercier", "Blanc", "Guérin", "Faure", "Rousseau", "Perrin", "Masson", "Picard", "Renaud", "Aubert", "Lemaire"],
  bg: ["Petrov", "Ivanov", "Dimitrov", "Georgiev", "Nikolov", "Todorov", "Stoyanov", "Kolev", "Angelov", "Marinov", "Yordanov", "Popov", "Vasilev", "Hristov", "Atanasov", "Iliev", "Mihaylov", "Kostov"],
  int: ["Rossi", "García", "Müller", "Smith", "Kowalski", "Haddad", "Benali", "Nguyen", "Silva", "Novak", "Papadopoulos", "Yilmaz", "Andersen", "Costa", "Schneider", "O'Brien", "Tanaka", "Kim"],
} as const;

const FIRST = {
  F: { fr: ["Léa", "Chloé", "Manon", "Camille", "Inès", "Jade", "Louise", "Alice", "Zoé", "Juliette", "Lina", "Rose", "Anna", "Margaux", "Elsa"], bg: ["Maria", "Viktoria", "Elena", "Nikol", "Aleksandra", "Gergana", "Raya", "Kalina", "Yana", "Siyana"], int: ["Sofia", "Emma", "Mia", "Laila", "Yasmin", "Hana", "Olivia", "Nora", "Ava", "Leila"] },
  M: { fr: ["Lucas", "Hugo", "Louis", "Gabriel", "Arthur", "Jules", "Adam", "Raphaël", "Paul", "Nathan", "Tom", "Théo", "Noé", "Victor", "Sacha"], bg: ["Georgi", "Ivan", "Dimitar", "Aleksandar", "Nikolay", "Martin", "Kaloyan", "Boris", "Viktor", "Stefan"], int: ["Leo", "Marco", "Omar", "Daniel", "Elias", "David", "Yusuf", "Liam", "Mateo", "Karim"] },
} as const;

const ADULT_FIRST = {
  F: ["Isabelle", "Nathalie", "Sophie", "Céline", "Aurélie", "Mariya", "Desislava", "Teodora", "Silvia", "Anna", "Laura", "Fatima", "Claudia", "Julia"],
  M: ["Thomas", "Nicolas", "Julien", "Sébastien", "Olivier", "Plamen", "Todor", "Krasimir", "Marco", "Andreas", "Ahmed", "Pedro", "Mark", "Pierre"],
} as const;

const OCCUPATIONS = ["Ingénieure", "Diplomate", "Médecin", "Enseignant", "Chef de projet", "Architecte", "Juriste", "Consultant", "Entrepreneur", "Comptable", "Développeuse", "Journaliste", "Pharmacienne", "Militaire", "Sans profession"];
const NATIONALITY = { fr: "FR", bg: "BG", int: ["IT", "ES", "DE", "GB", "PL", "LB", "MA", "VN", "PT", "CZ", "GR", "TR", "DK", "BR", "IE", "JP", "KR"] } as const;
const LANG = { fr: "fr", bg: "bg" } as const;

const ALLERGENS = ["arachide", "fruits à coque", "lait", "œuf", "gluten", "kiwi", "pollens", "piqûres d'hyménoptères", "pénicilline"];

/* ---------- Matières et volumes (simplifiés) ---------- */

const COLLEGE_SUBJECTS: [string, number][] = [
  ["Français", 4], ["Mathématiques", 4], ["Histoire-géographie", 3], ["Anglais", 3], ["Bulgare", 2],
  ["SVT", 2], ["Physique-chimie", 2], ["Technologie", 1], ["EPS", 3], ["Arts plastiques", 1], ["Éducation musicale", 1],
];
const LYCEE_SUBJECTS: [string, number][] = [
  ["Français", 4], ["Mathématiques", 4], ["Histoire-géographie", 3], ["Anglais", 3], ["Bulgare", 2],
  ["SVT", 2], ["Physique-chimie", 3], ["EPS", 2], ["SES", 2], ["Philosophie", 2],
];

/** Cycle terminal : tronc commun ; les spécialités sont des groupes, en barrettes. */
const TERMINAL_COMMON: Record<"1RE" | "TLE", [string, number][]> = {
  "1RE": [["Français", 4], ["Histoire-géographie", 3], ["Anglais", 3], ["Bulgare", 2], ["EPS", 2], ["Enseignement scientifique", 2]],
  TLE: [["Philosophie", 4], ["Histoire-géographie", 3], ["Anglais", 3], ["Bulgare", 2], ["EPS", 2], ["Enseignement scientifique", 2]],
};

/** Matières enseignées par les professeurs d'une autre discipline. */
const TAUGHT_BY: Record<string, string> = { "Enseignement scientifique": "Physique-chimie", HGGSP: "Histoire-géographie", "LLCER Anglais": "Anglais" };

/** Enseignants du second degré par matière (Les Tilleuls). */
const SECONDARY_TEACHERS: [string, number][] = [
  ["Français", 6], ["Mathématiques", 6], ["Histoire-géographie", 4], ["Anglais", 5], ["Bulgare", 3],
  ["SVT", 3], ["Physique-chimie", 4], ["Technologie", 1], ["EPS", 4], ["Arts plastiques", 1],
  ["Éducation musicale", 1], ["SES", 1], ["Philosophie", 1], ["Espagnol", 2], ["Allemand", 1], ["Théorie de la connaissance", 1],
];

/* ---------- Écriture par lots ---------- */

async function insertMany<T extends Record<string, unknown>>(db: Db, table: Parameters<Db["insert"]>[0], rows: T[]) {
  for (let i = 0; i < rows.length; i += 400) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await db.insert(table).values(rows.slice(i, i + 400) as any);
  }
}

type SchoolSpec = {
  seed: number;
  code: string;
  name: string;
  city: string;
  country: string;
  domain: string;
  /** [code niveau, noms de classes, effectif min, effectif max] */
  classes: [string, string[], number, number][];
  secondary: boolean;
  personas: { direction: [string, string]; vieScolaire: [string, string]; comptabilite: [string, string] };
};

const TILLEULS: SchoolSpec = {
  seed: 2026,
  code: "TIL",
  name: "Lycée international Les Tilleuls",
  city: "Sofia",
  country: "BG",
  domain: "tilleuls.myschool.example",
  secondary: true,
  classes: [
    ["PS", ["PS"], 18, 20], ["MS", ["MS"], 18, 20], ["GS", ["GS"], 19, 21],
    ["CP", ["CP"], 20, 22], ["CE1", ["CE1"], 20, 22], ["CE2", ["CE2"], 20, 22], ["CM1", ["CM1"], 21, 23], ["CM2", ["CM2"], 21, 23],
    ["6E", ["6e A", "6e B"], 23, 25], ["5E", ["5e A", "5e B"], 23, 25], ["4E", ["4e A", "4e B"], 22, 25], ["3E", ["3e A", "3e B"], 22, 25],
    ["2NDE", ["2de A", "2de B"], 23, 25], ["1RE", ["1re A", "1re B"], 22, 24], ["TLE", ["Tle A", "Tle B"], 21, 24],
  ],
  personas: {
    direction: ["Hélène", "Garnier"],
    vieScolaire: ["Karim", "Benali"],
    comptabilite: ["Elena", "Dimitrova"],
  },
};


const SHORT: Record<string, string> = { Mathématiques: "Maths", "Physique-chimie": "Physique-chimie", "LLCER Anglais": "LLCER Anglais" };

const slug = (v: string) =>
  v.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z]+/g, "");

const iso = (y: number, m: number, d: number) =>
  `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

export async function seedDemo(db: Db) {
  await seedSchool(db, TILLEULS);
}

async function seedSchool(db: Db, spec: SchoolSpec) {
  const r = rng(spec.seed);

  await db.insert(s.school).values({
    id: r.uuid(),
    code: spec.code,
    name: spec.name,
    city: spec.city,
    country: spec.country,
    framework: "AEFE",
    timezone: "Europe/Sofia",
    locales: ["fr", "en", "bg"],
    settings: {
      absenceReportThreshold: 4,
      workloadAlertThreshold: 3,
      biToTwenty: { "1": 4, "2": 7, "3": 10, "4": 12, "5": 14, "6": 16, "7": 18 },
    },
  });

  const yearId = r.uuid();
  await db.insert(s.schoolYear).values({ id: yearId, label: "2026-2027", startsOn: "2026-09-01", endsOn: "2027-07-03", isCurrent: true });

  const levelIds = new Map<string, string>();
  await insertMany(
    db,
    s.level,
    LEVELS.map(([code, label, stage], i) => {
      const lid = r.uuid();
      levelIds.set(code, lid);
      return { id: lid, code, label, stage, sort: i };
    }),
  );

  const trackIds = { BFI: r.uuid(), BI: r.uuid() };
  if (spec.secondary) {
    await insertMany(db, s.track, [
      { id: trackIds.BFI, code: "BFI", label: "Baccalauréat Français International" },
      { id: trackIds.BI, code: "BI", label: "Baccalauréat International" },
    ]);
  }

  /* ----- Personnel ----- */
  type StaffRow = typeof s.staff.$inferInsert & { id: string; load: number };
  const staffRows: StaffRow[] = [];
  const users: (typeof s.appUser.$inferInsert)[] = [];
  const memberships: (typeof s.membership.$inferInsert)[] = [];
  const usedEmails = new Set<string>();

  const addStaff = (first: string, last: string, fn: string, subjects: string[], maxHours: number | null, persona?: string, role?: s.Role) => {
    const sid = r.uuid();
    const uid = r.uuid();
    let email = `${slug(first)}.${slug(last)}@${spec.domain}`;
    for (let n = 2; usedEmails.has(email); n++) email = `${slug(first)}.${slug(last)}${n}@${spec.domain}`;
    usedEmails.add(email);
    users.push({ id: uid, email, displayName: `${first} ${last}` });
    staffRows.push({ id: sid, userId: uid, firstName: first, lastName: last, email, function: fn, subjects, maxHours, load: 0 });
    const mapped: s.Role = role ?? (fn === "professeur" ? "professeur" : fn === "comptabilite" ? "comptabilite" : "admin");
    memberships.push({ id: r.uuid(), userId: uid, role: mapped, staffId: sid, demoLabel: persona ?? null });
    return sid;
  };

  const p = spec.personas;
  addStaff(p.direction[0], p.direction[1], "direction", [], null);
  addStaff(p.vieScolaire[0], p.vieScolaire[1], "vie_scolaire", [], null, "CPE");
  addStaff(p.comptabilite[0], p.comptabilite[1], "comptabilite", [], null, "Comptable");

  const adultName = () => {
    const sex = r.chance(0.6) ? "F" : "M";
    const origin = r.pick(["fr", "fr", "bg", "int"] as const);
    return [r.pick(ADULT_FIRST[sex]), r.pick(FAMILY_NAMES[origin])] as const;
  };

  // Professeurs des écoles : un par classe du premier degré.
  const primaryClasses = spec.classes.filter(([lv]) => !["6E", "5E", "4E", "3E", "2NDE", "1RE", "TLE"].includes(lv));
  const peIds: string[] = [];
  for (let i = 0; i < primaryClasses.length; i++) {
    const [f, l] = adultName();
    peIds.push(addStaff(f, l, "professeur", ["Polyvalent"], 24, undefined));
  }
  // Spécialistes de langue au primaire.
  const primaryLang: string[] = [];
  for (const subj of spec.secondary ? ["Anglais", "Anglais", "Bulgare", "Bulgare"] : ["Anglais", "Bulgare"]) {
    const [f, l] = adultName();
    primaryLang.push(addStaff(f, l, "professeur", [subj], 18));
  }
  // Second degré.
  const bySubject = new Map<string, string[]>();
  if (spec.secondary) {
    let first = true;
    for (const [subj, n] of SECONDARY_TEACHERS) {
      for (let k = 0; k < n; k++) {
        const [f, l] = first ? (["Julien", "Moreau"] as const) : adultName();
        const max = r.pick([15, 18, 18, 18, 20]);
        const sid = addStaff(f, l, "professeur", [subj], max, first ? "Professeur de français (PP 6e A)" : undefined);
        first = false;
        bySubject.set(subj, [...(bySubject.get(subj) ?? []), sid]);
      }
    }
  }

  await insertMany(db, s.appUser, users);
  await insertMany(db, s.staff, staffRows.map(({ load: _load, ...row }) => row));

  /* ----- Classes et enseignements ----- */
  type ClassInfo = { id: string; name: string; level: string; size: number; track: "BFI" | "BI" | null };
  const classes: ClassInfo[] = [];
  const classRows: (typeof s.schoolClass.$inferInsert)[] = [];
  const teachingRows: (typeof s.teaching.$inferInsert)[] = [];
  const staffById = new Map(staffRows.map((x) => [x.id, x]));

  let peIdx = 0;
  const mainTeachers = new Set<string>();
  for (const [lv, names, min, max] of spec.classes) {
    const isPrimary = !["6E", "5E", "4E", "3E", "2NDE", "1RE", "TLE"].includes(lv);
    for (const name of names) {
      const cid = r.uuid();
      const track = isPrimary ? null : name.endsWith("A") ? "BFI" : "BI";
      classes.push({ id: cid, name, level: lv, size: r.int(min, max), track });
      let mainTeacherId: string | null = null;

      if (isPrimary) {
        const pe = peIds[peIdx++];
        mainTeacherId = pe;
        teachingRows.push({ id: r.uuid(), classId: cid, staffId: pe, subject: "Polyvalent", weeklyHours: 21 });
        if (!["PS", "MS"].includes(lv)) {
          for (const subj of ["Anglais", "Bulgare"]) {
            const pool = primaryLang.filter((sid) => staffById.get(sid)!.subjects!.includes(subj));
            const t = pool.sort((a, b) => staffById.get(a)!.load - staffById.get(b)!.load)[0];
            staffById.get(t)!.load += 2;
            teachingRows.push({ id: r.uuid(), classId: cid, staffId: t, subject: subj, weeklyHours: 2 });
          }
        }
      } else {
        const subjects = lv === "1RE" || lv === "TLE" ? TERMINAL_COMMON[lv] : lv === "2NDE" ? LYCEE_SUBJECTS : COLLEGE_SUBJECTS;
        const list: [string, number][] = [...subjects];
        if (lv !== "6E") list.push(["LV2", 0]); // portée par les groupes
        if (track === "BI" && ["1RE", "TLE"].includes(lv)) list.push(["Théorie de la connaissance", 2]);
        for (const [subj, hours] of list) {
          if (subj === "LV2" || (subj === "Philosophie" && lv !== "TLE")) continue;
          const pool = bySubject.get(TAUGHT_BY[subj] ?? subj) ?? [];
          if (!pool.length) continue;
          const t = [...pool].sort((a, b) => staffById.get(a)!.load - staffById.get(b)!.load)[0];
          staffById.get(t)!.load += hours;
          teachingRows.push({ id: r.uuid(), classId: cid, staffId: t, subject: subj, weeklyHours: hours, coefficient: ["Français", "Mathématiques"].includes(subj) ? 3 : subj === "EPS" ? 1 : 2 });
          if (!mainTeacherId && ["Français", "Mathématiques", "Philosophie", "Histoire-géographie"].includes(subj) && !mainTeachers.has(t)) {
            mainTeacherId = t;
            mainTeachers.add(t);
          }
        }
      }
      classRows.push({ id: cid, yearId, levelId: levelIds.get(lv)!, name, mainTeacherId, room: isPrimary ? `P${classRows.length + 1}` : `S${100 + classRows.length}`, capacity: max + 2 });
    }
  }
  // Le professeur persona est PP de la 6e A.
  if (spec.secondary) {
    const sixA = classRows.find((c) => c.name === "6e A")!;
    const julien = bySubject.get("Français")![0];
    for (const c of classRows) if (c.mainTeacherId === julien) c.mainTeacherId = sixA.mainTeacherId;
    sixA.mainTeacherId = julien;
  }
  await insertMany(db, s.schoolClass, classRows);

  /* ----- Groupes (LV2, clubs) ----- */
  const groupRows: (typeof s.studyGroup.$inferInsert)[] = [];
  const lv2Groups: Record<string, string> = {};
  if (spec.secondary) {
    for (const lang of ["Espagnol", "Allemand"]) {
      const gid = r.uuid();
      lv2Groups[lang] = gid;
      groupRows.push({ id: gid, yearId, name: `LV2 ${lang}`, kind: "lv2", referentId: bySubject.get(lang)?.[0] ?? null, maxSize: 200 });
    }
  }
  const clubs = ["Chorale", "Robotique", "Théâtre", "Échecs"].map((name) => {
    const gid = r.uuid();
    groupRows.push({ id: gid, yearId, name: `Club ${name}`, kind: "club", maxSize: 24 });
    return gid;
  });
  const garderie = r.uuid();
  groupRows.push({ id: garderie, yearId, name: "Garderie du soir", kind: "garderie", maxSize: 40 });

  // Spécialités du cycle terminal : un groupe par spécialité et par niveau, placé dans une barrette.
  const g = rng(spec.seed + 1);
  const specGroups: { id: string; level: "1RE" | "TLE"; barrette: string; subject: string }[] = [];
  if (spec.secondary) {
    for (const lv of ["1RE", "TLE"] as const) {
      const { hours, barrettes } = SPECIALITES[lv];
      for (const [barrette, subjects] of Object.entries(barrettes)) {
        for (const subject of subjects) {
          const gid = g.uuid();
          const pool = bySubject.get(TAUGHT_BY[subject] ?? subject) ?? [];
          const t = [...pool].sort((a, b) => staffById.get(a)!.load - staffById.get(b)!.load)[0];
          staffById.get(t)!.load += hours;
          specGroups.push({ id: gid, level: lv, barrette, subject });
          groupRows.push({ id: gid, yearId, name: `Spé ${SHORT[subject] ?? subject} ${lv === "1RE" ? "1re" : "Tle"}`, kind: "specialite", levelId: levelIds.get(lv)!, barrette, subject, referentId: t, maxSize: 30 });
          teachingRows.push({ id: g.uuid(), groupId: gid, staffId: t, subject, weeklyHours: hours, coefficient: 3 });
        }
      }
    }
  }
  await insertMany(db, s.studyGroup, groupRows);
  await insertMany(db, s.teaching, teachingRows);

  /* ----- Familles, élèves, liens, inscriptions ----- */
  const students: (typeof s.student.$inferInsert)[] = [];
  const persons: (typeof s.person.$inferInsert)[] = [];
  const links: (typeof s.studentPerson.$inferInsert)[] = [];
  const enrollments: (typeof s.enrollment.$inferInsert)[] = [];
  const groupMemberships: (typeof s.groupMembership.$inferInsert)[] = [];
  const consents: (typeof s.consent.$inferInsert)[] = [];
  const health: (typeof s.healthRecord.$inferInsert)[] = [];
  const plans: (typeof s.supportPlan.$inferInsert)[] = [];

  // Places libres par classe, pour placer les fratries.
  const seats = classes.flatMap((c) => Array.from({ length: c.size }, () => c));
  for (let i = seats.length - 1; i > 0; i--) {
    const j = Math.floor(r.next() * (i + 1));
    [seats[i], seats[j]] = [seats[j], seats[i]];
  }

  let familyNo = 0;
  let studentNo = 0;
  let parentPersona: string | null = null;

  while (seats.length) {
    familyNo++;
    const origin = r.pick(["fr", "fr", "fr", "bg", "bg", "int"] as const);
    const familyName = r.pick(FAMILY_NAMES[origin]);
    const kids = Math.min(seats.length, r.chance(0.18) ? r.int(2, 3) : 1);
    // Fratrie : on prend des places dans des classes différentes.
    const taken: ClassInfo[] = [];
    for (let k = 0; k < kids; k++) {
      const idx = seats.findIndex((c) => !taken.some((t) => t.id === c.id));
      if (idx < 0) break;
      taken.push(seats.splice(idx, 1)[0]);
    }

    const forcePersona = spec.secondary && !parentPersona && taken.length >= 2;
    const separated = forcePersona || r.chance(0.08);
    const restricted = !forcePersona && separated && r.chance(0.25);

    const mkPerson = (sex: "F" | "M", lastName: string) => {
      const pid = r.uuid();
      const first = r.pick(ADULT_FIRST[sex]);
      persons.push({
        id: pid,
        civility: sex === "F" ? "Mme" : "M.",
        lastName,
        firstName: first,
        mobilePhone: `+359 8${r.int(7, 9)} ${r.int(100, 999)} ${r.int(1000, 9999)}`,
        email: `${slug(first)}.${slug(lastName)}${familyNo}@famille.example`,
        occupation: r.pick(OCCUPATIONS),
        commLanguage: origin === "bg" ? "bg" : origin === "int" ? r.pick(["en", "fr"]) : "fr",
        address: `${r.int(1, 120)} ul. ${r.pick(["Vitosha", "Rakovski", "Shipka", "Oborishte", "Tsar Simeon", "Graf Ignatiev"])}, ${spec.city}`,
      });
      return pid;
    };
    const mother = mkPerson("F", r.chance(0.7) ? familyName : r.pick(FAMILY_NAMES[origin]));
    const father = r.chance(0.92) || separated || forcePersona ? mkPerson("M", familyName) : null;

    if (forcePersona) {
      parentPersona = mother;
    }

    for (const cls of taken) {
      studentNo++;
      const sid = r.uuid();
      const sex = r.chance(0.5) ? "F" : "M";
      const lvIndex = LEVELS.findIndex(([c]) => c === cls.level);
      const by = 2023 - lvIndex;
      const birth = iso(by - (r.chance(0.05) ? 1 : 0), r.int(1, 12), r.int(1, 28));
      const nat: string[] = origin === "int" ? [r.pick(NATIONALITY.int)] : [NATIONALITY[origin]];
      if (r.chance(0.3)) nat.push(origin === "fr" ? "BG" : "FR");
      const mother_tongue = origin === "int" ? r.pick(["en", "it", "es", "de", "ar"]) : LANG[origin];
      students.push({
        id: sid,
        studentNumber: `${spec.code}-${String(studentNo).padStart(4, "0")}`,
        lastName: familyName.toUpperCase(),
        firstNames: r.pick(FIRST[sex][origin]),
        birthDate: birth,
        birthPlace: origin === "bg" ? r.pick(["Sofia", "Plovdiv", "Varna"]) : origin === "fr" ? r.pick(["Paris", "Lyon", "Toulouse", "Sofia"]) : r.pick(["Rome", "Madrid", "London", "Berlin", "Beyrouth"]),
        sex,
        nationalities: nat,
        motherTongue: mother_tongue,
        languages: Array.from(new Set([mother_tongue, "fr", r.chance(0.6) ? "en" : "bg"])),
        status: "actif",
        entryDate: iso(Math.max(by + 3, 2016) + r.int(0, Math.max(0, 2026 - Math.max(by + 3, 2016))), 9, 1),
      });

      const isSecondary = cls.track !== null;
      enrollments.push({
        id: r.uuid(),
        studentId: sid,
        yearId,
        levelId: levelIds.get(cls.level)!,
        classId: cls.id,
        trackId: cls.track ? trackIds[cls.track] : null,
        regime: r.chance(0.85) ? "demi_pensionnaire" : "externe",
        repeating: isSecondary && r.chance(0.03),
        status: "confirme",
        exitAuthorization: ["2NDE", "1RE", "TLE"].includes(cls.level) ? r.pick(["libre", "libre", "fin_des_cours"]) : isSecondary ? r.pick(["aucune", "fin_des_cours"]) : "aucune",
        startsOn: "2026-09-01",
      });

      // Liens responsables.
      const residence = separated ? "alternee" : "principale";
      links.push({ id: r.uuid(), studentId: sid, personId: mother, relationship: "mere", residence, contactOrder: 1, emergencyContact: true, isPayer: true, payerSharePct: separated || !father ? (father ? 50 : 100) : 100 });
      if (father) {
        links.push({
          id: r.uuid(),
          studentId: sid,
          personId: father,
          relationship: "pere",
          residence: restricted ? "aucune" : residence,
          contactOrder: 2,
          emergencyContact: !restricted,
          canPickUp: !restricted,
          isPayer: separated && !restricted,
          payerSharePct: separated && !restricted ? 50 : null,
          parentalAuthority: !restricted,
          canSeeReports: !restricted,
          canSeeGrades: !restricted,
          canSeeAbsences: !restricted,
          canSeeInvoices: separated && !restricted,
          canReceiveMessages: !restricted,
        });
      }

      // Groupes.
      if (isSecondary && cls.level !== "6E") {
        groupMemberships.push({ id: r.uuid(), groupId: r.chance(0.65) ? lv2Groups.Espagnol : lv2Groups.Allemand, studentId: sid, startsOn: "2026-09-01" });
      }
      if (r.chance(0.2)) groupMemberships.push({ id: r.uuid(), groupId: r.pick(clubs), studentId: sid, startsOn: "2026-09-15" });
      if (cls.level === "1RE" || cls.level === "TLE") {
        for (const barrette of Object.keys(SPECIALITES[cls.level].barrettes)) {
          const choice = g.pick(specGroups.filter((x) => x.level === cls.level && x.barrette === barrette));
          groupMemberships.push({ id: g.uuid(), groupId: choice.id, studentId: sid, startsOn: "2026-09-01" });
        }
      }
      if (!isSecondary && r.chance(0.25)) groupMemberships.push({ id: r.uuid(), groupId: garderie, studentId: sid, startsOn: "2026-09-01" });

      // Consentements (historisés) : SMS seulement avec accord explicite.
      for (const kind of ["droit_image", "sorties_scolaires", "transport", "soins_urgence", "sms"] as const) {
        const granted = kind === "soins_urgence" ? true : kind === "sms" ? r.chance(0.7) : r.chance(0.9);
        if (r.chance(0.08)) {
          consents.push({ id: r.uuid(), studentId: sid, kind, granted: !granted, signedBy: mother, signedAt: new Date("2026-06-20T10:00:00Z") });
        }
        consents.push({ id: r.uuid(), studentId: sid, kind, granted, signedBy: mother, signedAt: new Date("2026-08-28T09:00:00Z") });
      }

      // Santé (fictive), chiffrée.
      const allergy = r.chance(0.1);
      const pai = allergy && r.chance(0.5);
      if (allergy || r.chance(0.06)) {
        health.push({
          studentId: sid,
          hasAlert: allergy,
          detailsEnc: seal({
            bloodGroup: r.chance(0.5) ? r.pick(["A+", "O+", "B+", "AB+", "O-"]) : null,
            doctor: `Dr ${r.pick(FAMILY_NAMES.bg)}`,
            hospital: r.pick(["Hôpital Tokuda", "Hôpital Pirogov", "Clinique Sainte-Sophie"]),
            insurance: r.pick(["CFE", "Allianz Care", "NZOK", "AXA International"]),
            vaccinesUpToDate: r.chance(0.95),
            allergies: allergy ? [{ substance: r.pick(ALLERGENS), severity: r.pick(["légère", "modérée", "sévère"]), action: pai ? "Appliquer le PAI : stylo d'adrénaline dans la trousse d'urgence" : "Éviter l'allergène, prévenir l'infirmerie" }] : [],
            treatments: r.chance(0.3) ? [{ drug: r.pick(["Ventoline", "Cétirizine", "Méthylphénidate"]), dosage: "selon ordonnance", schedule: r.pick(["matin", "midi", "si besoin"]) }] : [],
            notes: "Données fictives de démonstration.",
          }),
        });
      }
      if (pai) plans.push({ id: r.uuid(), studentId: sid, kind: "PAI", startsOn: "2026-09-10", accommodations: "Trousse d'urgence suivie en sortie scolaire ; repas adapté.", detailsEnc: seal({ protocol: "Protocole signé par le médecin scolaire (fictif)." }) });
      if (r.chance(0.035)) plans.push({ id: r.uuid(), studentId: sid, kind: "PAP", startsOn: "2026-09-20", accommodations: r.pick(["Tiers temps aux évaluations, police agrandie.", "Consignes reformulées à l'oral, place au premier rang.", "Usage de l'ordinateur pour l'écrit."]), detailsEnc: seal({ diagnosis: r.pick(["Dyslexie", "Dyspraxie", "TDAH"]) }) });
      if (r.chance(0.01)) plans.push({ id: r.uuid(), studentId: sid, kind: "PPS", startsOn: "2026-09-01", accommodations: "Accompagnement AESH 12 h/semaine ; tiers temps.", detailsEnc: seal({ notification: "Notification MDPH (fictive)." }) });
    }
  }

  await insertMany(db, s.student, students);
  await insertMany(db, s.person, persons);
  await insertMany(db, s.studentPerson, links);
  await insertMany(db, s.enrollment, enrollments);
  await insertMany(db, s.groupMembership, groupMemberships);
  await insertMany(db, s.consent, consents);
  await insertMany(db, s.healthRecord, health);
  await insertMany(db, s.supportPlan, plans);

  // Compte parent de démonstration : responsable de plusieurs enfants (garde alternée si tirée).
  if (parentPersona) {
    const pr = persons.find((x) => x.id === parentPersona)!;
    const uid = r.uuid();
    await db.insert(s.appUser).values({ id: uid, email: pr.email!, displayName: `${pr.firstName} ${pr.lastName}` });
    memberships.push({ id: r.uuid(), userId: uid, role: "parent", personId: pr.id, demoLabel: "Mère de plusieurs élèves" });

    // Compte élève de démonstration : un de ses enfants, au collège ou au lycée si possible.
    const kids = links.filter((l) => l.personId === parentPersona).map((l) => students.find((x) => x.id === l.studentId)!);
    const classOf = (id: string) => classes.find((c) => c.id === enrollments.find((e) => e.studentId === id)!.classId)!;
    const kid = kids.find((k) => classOf(k.id!).track !== null) ?? kids[0];
    const kuid = r.uuid();
    await db.insert(s.appUser).values({ id: kuid, email: `${slug(kid.firstNames)}.${slug(kid.lastName)}@eleves.${spec.domain}`, displayName: `${kid.firstNames} ${kid.lastName.charAt(0)}${kid.lastName.slice(1).toLowerCase()}` });
    memberships.push({ id: r.uuid(), userId: kuid, role: "eleve", studentId: kid.id, demoLabel: `Élève de ${classOf(kid.id!).name}` });
  }
  await insertMany(db, s.membership, memberships);

  const periods = [
    { id: g.uuid(), yearId, code: "T1", label: "1er trimestre", startsOn: "2026-09-01", endsOn: "2026-11-30" },
    { id: g.uuid(), yearId, code: "T2", label: "2e trimestre", startsOn: "2026-12-01", endsOn: "2027-02-28" },
    { id: g.uuid(), yearId, code: "T3", label: "3e trimestre", startsOn: "2027-03-01", endsOn: "2027-07-03" },
  ];
  await insertMany(db, s.period, periods);

  const timetableInput = {
    classes: classRows.map((c) => {
      const k = classes.find((x) => x.id === c.id)!;
      return { id: c.id!, level: k.level, primary: k.track === null, room: c.room ?? null };
    }),
    groups: specGroups,
    teachings: teachingRows.map((t) => ({ id: t.id!, classId: t.classId ?? null, groupId: t.groupId ?? null, staffId: t.staffId, subject: t.subject, weeklyHours: t.weeklyHours })),
    enrollments: enrollments.map((e) => ({ studentId: e.studentId, classId: e.classId! })),
    groupMembers: groupMemberships.filter((m) => specGroups.some((x) => x.id === m.groupId)).map((m) => ({ studentId: m.studentId, groupId: m.groupId })),
    personaTeacherId: bySubject.get("Français")?.[0],
  };
  await seedTimetableAndAttendance(db, r, rng, timetableInput);
  await seedGrades(db, rng(spec.seed + 2), {
    periods,
    secondaryClassIds: new Set(classes.filter((c) => c.track !== null).map((c) => c.id)),
    teachings: timetableInput.teachings,
    enrollments: timetableInput.enrollments,
    groupMembers: timetableInput.groupMembers,
  });
}
