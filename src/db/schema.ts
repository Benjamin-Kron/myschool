/**
 * MySchool — schéma de données v1 (socle + dossier élève + santé).
 * Référence : docs/master-data-eleve-v1.md
 *
 * Règles transversales :
 * - Chaque table métier porte `school_id` : isolation par établissement via RLS (drizzle/*_rls.sql).
 * - Rien ne se supprime : on clôture (ends_on / status) et on garde l'auteur.
 * - Ce qui change chaque année va sur `enrollment`, pas sur `student`.
 */
import { sql } from "drizzle-orm";
import {
  bigserial,
  boolean,
  date,
  index,
  jsonb,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const id = () => uuid("id").primaryKey().defaultRandom();
const schoolId = () => uuid("school_id").notNull().references(() => school.id);
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const createdBy = () => uuid("created_by");

/* ------------------------------------------------------------------ */
/* Nomenclatures                                                       */
/* ------------------------------------------------------------------ */

export const roleEnum = pgEnum("role", [
  "direction",
  "vie_scolaire",
  "infirmerie",
  "professeur",
  "parent",
  "eleve",
  "comptabilite",
]);

export const studentStatusEnum = pgEnum("student_status", [
  "candidat",
  "admis",
  "inscrit",
  "actif",
  "sorti",
  "ancien",
]);

export const sexEnum = pgEnum("sex", ["F", "M", "X"]);

export const relationshipEnum = pgEnum("relationship", [
  "mere",
  "pere",
  "tuteur",
  "beau_parent",
  "grand_parent",
  "educateur",
  "autre",
]);

export const residenceEnum = pgEnum("residence", ["principale", "alternee", "aucune"]);

export const regimeEnum = pgEnum("regime", ["externe", "demi_pensionnaire", "interne"]);

export const enrollmentStatusEnum = pgEnum("enrollment_status", [
  "pre_inscrit",
  "confirme",
  "annule",
  "liste_attente",
]);

/** Fusion de la case « autorisé à sortir » et du consentement « sortie seul » (limite du prototype). */
export const exitAuthorizationEnum = pgEnum("exit_authorization", [
  "aucune",
  "fin_des_cours",
  "libre",
]);

export const consentKindEnum = pgEnum("consent_kind", [
  "droit_image",
  "sorties_scolaires",
  "transport",
  "soins_urgence",
  "sms",
]);

export const supportPlanKindEnum = pgEnum("support_plan_kind", ["PAI", "PAP", "PPS", "PPRE", "EXAMEN"]);

export const groupKindEnum = pgEnum("group_kind", [
  "lv2",
  "option",
  "specialite",
  "soutien",
  "club",
  "garderie",
  "composante_parcours",
]);

/* ------------------------------------------------------------------ */
/* Socle                                                               */
/* ------------------------------------------------------------------ */

export type SchoolSettings = {
  /** Demi-journées non justifiées sur un mois avant signalement (France : 4). */
  absenceReportThreshold: number;
  /** Devoirs le même jour pour une classe à partir desquels on alerte. */
  workloadAlertThreshold: number;
  /** Conversion indicative BI 1–7 → /20, pour les statistiques seulement. */
  biToTwenty: Record<string, number>;
};

export const school = pgTable("school", {
  id: id(),
  code: text("code").notNull().unique(),
  name: text("name").notNull(),
  city: text("city").notNull(),
  country: text("country").notNull(),
  /** Cadre réglementaire : AEFE (français hors de France), homologué, local. */
  framework: text("framework").notNull().default("AEFE"),
  timezone: text("timezone").notNull(),
  locales: text("locales").array().notNull().default(sql`ARRAY['fr']::text[]`),
  settings: jsonb("settings").$type<SchoolSettings>().notNull(),
  createdAt: createdAt(),
});

export const schoolYear = pgTable(
  "school_year",
  {
    id: id(),
    schoolId: schoolId(),
    label: text("label").notNull(),
    startsOn: date("starts_on").notNull(),
    endsOn: date("ends_on").notNull(),
    isCurrent: boolean("is_current").notNull().default(false),
  },
  (t) => [uniqueIndex("school_year_label_uq").on(t.schoolId, t.label)],
);

export const level = pgTable(
  "level",
  {
    id: id(),
    schoolId: schoolId(),
    code: text("code").notNull(),
    label: text("label").notNull(),
    /** maternelle, elementaire, college, lycee */
    stage: text("stage").notNull(),
    sort: smallint("sort").notNull(),
  },
  (t) => [uniqueIndex("level_code_uq").on(t.schoolId, t.code)],
);

export const track = pgTable(
  "track",
  {
    id: id(),
    schoolId: schoolId(),
    /** BI (Baccalauréat International) ou BFI (Baccalauréat Français International). */
    code: text("code").notNull(),
    label: text("label").notNull(),
  },
  (t) => [uniqueIndex("track_code_uq").on(t.schoolId, t.code)],
);

export const staff = pgTable(
  "staff",
  {
    id: id(),
    schoolId: schoolId(),
    userId: uuid("user_id").references(() => appUser.id),
    lastName: text("last_name").notNull(),
    firstName: text("first_name").notNull(),
    email: text("email"),
    /** direction, vie_scolaire, infirmerie, professeur, comptabilite */
    function: text("function").notNull(),
    subjects: text("subjects").array().notNull().default(sql`ARRAY[]::text[]`),
    /** Service hebdomadaire maximum (15, 18 ou 20 h selon le statut). */
    maxHours: smallint("max_hours"),
    endsOn: date("ends_on"),
    createdAt: createdAt(),
  },
  (t) => [index("staff_school_idx").on(t.schoolId)],
);

export const schoolClass = pgTable(
  "class",
  {
    id: id(),
    schoolId: schoolId(),
    yearId: uuid("year_id").notNull().references(() => schoolYear.id),
    levelId: uuid("level_id").notNull().references(() => level.id),
    name: text("name").notNull(),
    mainTeacherId: uuid("main_teacher_id").references(() => staff.id),
    room: text("room"),
    capacity: smallint("capacity"),
  },
  (t) => [uniqueIndex("class_name_uq").on(t.schoolId, t.yearId, t.name)],
);

/** Enseignement simplifié : quel professeur intervient dans quelle classe (avant l'entité séance). */
export const teaching = pgTable(
  "teaching",
  {
    id: id(),
    schoolId: schoolId(),
    classId: uuid("class_id").notNull().references(() => schoolClass.id),
    staffId: uuid("staff_id").notNull().references(() => staff.id),
    subject: text("subject").notNull(),
    weeklyHours: smallint("weekly_hours").notNull(),
    coefficient: smallint("coefficient").notNull().default(1),
  },
  (t) => [index("teaching_class_idx").on(t.classId), index("teaching_staff_idx").on(t.staffId)],
);

/* ------------------------------------------------------------------ */
/* Comptes                                                             */
/* ------------------------------------------------------------------ */

export const appUser = pgTable("app_user", {
  id: id(),
  email: text("email").notNull().unique(),
  displayName: text("display_name").notNull(),
  createdAt: createdAt(),
});

export const membership = pgTable(
  "membership",
  {
    id: id(),
    userId: uuid("user_id").notNull().references(() => appUser.id),
    schoolId: schoolId(),
    role: roleEnum("role").notNull(),
    staffId: uuid("staff_id").references(() => staff.id),
    personId: uuid("person_id").references(() => person.id),
    studentId: uuid("student_id").references(() => student.id),
    /** Persona proposée sur l'écran de connexion de démonstration. */
    demoLabel: text("demo_label"),
    endsOn: date("ends_on"),
  },
  (t) => [index("membership_user_idx").on(t.userId)],
);

/* ------------------------------------------------------------------ */
/* Dossier élève                                                       */
/* ------------------------------------------------------------------ */

export const student = pgTable(
  "student",
  {
    id: id(),
    schoolId: schoolId(),
    studentNumber: text("student_number").notNull(),
    nationalId: text("national_id"),
    lastName: text("last_name").notNull(),
    firstNames: text("first_names").notNull(),
    usualLastName: text("usual_last_name"),
    usualFirstName: text("usual_first_name"),
    birthDate: date("birth_date").notNull(),
    birthPlace: text("birth_place"),
    birthCountry: text("birth_country"),
    sex: sexEnum("sex").notNull(),
    nationalities: text("nationalities").array().notNull().default(sql`ARRAY[]::text[]`),
    motherTongue: text("mother_tongue"),
    languages: text("languages").array().notNull().default(sql`ARRAY[]::text[]`),
    status: studentStatusEnum("status").notNull().default("actif"),
    entryDate: date("entry_date"),
    exitDate: date("exit_date"),
    exitReason: text("exit_reason"),
    destinationSchool: text("destination_school"),
    createdAt: createdAt(),
    createdBy: createdBy(),
  },
  (t) => [
    uniqueIndex("student_number_uq").on(t.schoolId, t.studentNumber),
    index("student_name_idx").on(t.schoolId, t.lastName),
  ],
);

export const person = pgTable(
  "person",
  {
    id: id(),
    schoolId: schoolId(),
    civility: text("civility"),
    lastName: text("last_name").notNull(),
    firstName: text("first_name").notNull(),
    mobilePhone: text("mobile_phone"),
    homePhone: text("home_phone"),
    workPhone: text("work_phone"),
    email: text("email"),
    occupation: text("occupation"),
    employer: text("employer"),
    commLanguage: text("comm_language").notNull().default("fr"),
    address: text("address"),
    createdAt: createdAt(),
    createdBy: createdBy(),
  },
  (t) => [index("person_school_idx").on(t.schoolId)],
);

/** Lien élève ↔ personne : ce qui change d'un enfant à l'autre (droits, garde, contact). */
export const studentPerson = pgTable(
  "student_person",
  {
    id: id(),
    schoolId: schoolId(),
    studentId: uuid("student_id").notNull().references(() => student.id),
    personId: uuid("person_id").notNull().references(() => person.id),
    relationship: relationshipEnum("relationship").notNull(),
    parentalAuthority: boolean("parental_authority").notNull().default(true),
    residence: residenceEnum("residence").notNull().default("principale"),
    contactOrder: smallint("contact_order").notNull().default(1),
    emergencyContact: boolean("emergency_contact").notNull().default(false),
    canPickUp: boolean("can_pick_up").notNull().default(true),
    isPayer: boolean("is_payer").notNull().default(false),
    payerSharePct: smallint("payer_share_pct"),
    canSeeReports: boolean("can_see_reports").notNull().default(true),
    canSeeGrades: boolean("can_see_grades").notNull().default(true),
    canSeeAbsences: boolean("can_see_absences").notNull().default(true),
    canSeeInvoices: boolean("can_see_invoices").notNull().default(true),
    canReceiveMessages: boolean("can_receive_messages").notNull().default(true),
    startsOn: date("starts_on").notNull().defaultNow(),
    endsOn: date("ends_on"),
    createdBy: createdBy(),
  },
  (t) => [index("sp_student_idx").on(t.studentId), index("sp_person_idx").on(t.personId)],
);

export const enrollment = pgTable(
  "enrollment",
  {
    id: id(),
    schoolId: schoolId(),
    studentId: uuid("student_id").notNull().references(() => student.id),
    yearId: uuid("year_id").notNull().references(() => schoolYear.id),
    levelId: uuid("level_id").notNull().references(() => level.id),
    classId: uuid("class_id").references(() => schoolClass.id),
    trackId: uuid("track_id").references(() => track.id),
    regime: regimeEnum("regime").notNull().default("demi_pensionnaire"),
    repeating: boolean("repeating").notNull().default(false),
    status: enrollmentStatusEnum("status").notNull().default("confirme"),
    exitAuthorization: exitAuthorizationEnum("exit_authorization").notNull().default("aucune"),
    startsOn: date("starts_on").notNull(),
    endsOn: date("ends_on"),
    createdBy: createdBy(),
  },
  (t) => [
    index("enrollment_student_idx").on(t.studentId),
    index("enrollment_class_idx").on(t.classId),
  ],
);

export const studyGroup = pgTable("study_group", {
  id: id(),
  schoolId: schoolId(),
  yearId: uuid("year_id").notNull().references(() => schoolYear.id),
  name: text("name").notNull(),
  kind: groupKindEnum("kind").notNull(),
  referentId: uuid("referent_id").references(() => staff.id),
  maxSize: smallint("max_size"),
});

export const groupMembership = pgTable(
  "group_membership",
  {
    id: id(),
    schoolId: schoolId(),
    groupId: uuid("group_id").notNull().references(() => studyGroup.id),
    studentId: uuid("student_id").notNull().references(() => student.id),
    startsOn: date("starts_on").notNull(),
    endsOn: date("ends_on"),
  },
  (t) => [index("gm_student_idx").on(t.studentId), index("gm_group_idx").on(t.groupId)],
);

/** Consentements historisés : une ligne par décision, la plus récente fait foi. */
export const consent = pgTable(
  "consent",
  {
    id: id(),
    schoolId: schoolId(),
    studentId: uuid("student_id").notNull().references(() => student.id),
    kind: consentKindEnum("kind").notNull(),
    granted: boolean("granted").notNull(),
    signedBy: uuid("signed_by").references(() => person.id),
    signedAt: timestamp("signed_at", { withTimezone: true }).notNull().defaultNow(),
    expiresOn: date("expires_on"),
    createdBy: createdBy(),
  },
  (t) => [index("consent_student_idx").on(t.studentId, t.kind)],
);

/* ------------------------------------------------------------------ */
/* Santé (niveau « santé » : chiffré, lecture journalisée)            */
/* ------------------------------------------------------------------ */

export const healthRecord = pgTable("health_record", {
  studentId: uuid("student_id").primaryKey().references(() => student.id),
  schoolId: schoolId(),
  /** Alerte visible des enseignants et de la vie scolaire, sans le détail. */
  hasAlert: boolean("has_alert").notNull().default(false),
  /** Détail chiffré (AES-256-GCM) : allergies, traitements, médecin, assurance… */
  detailsEnc: text("details_enc").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  updatedBy: uuid("updated_by"),
});

export const supportPlan = pgTable(
  "support_plan",
  {
    id: id(),
    schoolId: schoolId(),
    studentId: uuid("student_id").notNull().references(() => student.id),
    kind: supportPlanKindEnum("kind").notNull(),
    startsOn: date("starts_on").notNull(),
    endsOn: date("ends_on"),
    /** Adaptations pédagogiques : niveau « pédagogique », visibles des enseignants. */
    accommodations: text("accommodations"),
    /** Justification médicale éventuelle, chiffrée. */
    detailsEnc: text("details_enc"),
    createdBy: createdBy(),
  },
  (t) => [index("support_plan_student_idx").on(t.studentId)],
);

/* ------------------------------------------------------------------ */
/* Journal d'audit (insertion seule)                                   */
/* ------------------------------------------------------------------ */

export const auditLog = pgTable(
  "audit_log",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    schoolId: schoolId(),
    userId: uuid("user_id"),
    role: roleEnum("role"),
    action: text("action").notNull(),
    entity: text("entity").notNull(),
    entityId: text("entity_id"),
    meta: jsonb("meta"),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("audit_school_at_idx").on(t.schoolId, t.at)],
);

export type Role = (typeof roleEnum.enumValues)[number];
