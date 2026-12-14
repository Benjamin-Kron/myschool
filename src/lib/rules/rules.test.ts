import { describe, expect, it } from "vitest";
import { applyRollCall, parentReportedAbsence, reachesReportThreshold, rollCallState, unjustifiedHalfDays, type AbsenceEntry } from "./absences";
import { advanceBulletin, correctBulletin, indicativeBiGrade, weightedAverage } from "./grades";
import { wouldOverload, workloadAlerts } from "./workload";
import { proposeSubstitutes, serviceOverload } from "./staffing";
import { canSendSms, currentConsent, custodyWarning, recipients, type GuardianLink } from "./privacy";
import { can } from "./access";

let n = 0;
const nid = () => `a${++n}`;
const slot = { rollCallId: "rc1", start: "2026-12-14T08:00", end: "2026-12-14T09:00" };

describe("appel et absences", () => {
  it("valider un appel crée les absences et retards", () => {
    const r = applyRollCall([], slot, [
      { studentId: "s1", state: "absent" },
      { studentId: "s2", state: "retard", minutesLate: 10 },
      { studentId: "s3", state: "present" },
    ], nid);
    expect(r.created.map((e) => [e.studentId, e.kind])).toEqual([["s1", "absence"], ["s2", "retard"]]);
    expect(r.created[1].minutesLate).toBe(10);
  });

  it("revalider remplace les entrées de cet appel sans doublon", () => {
    const first = applyRollCall([], slot, [{ studentId: "s1", state: "absent" }, { studentId: "s2", state: "absent" }], nid);
    const store = [...first.keep, ...first.created];
    const second = applyRollCall(store, slot, [{ studentId: "s1", state: "absent" }, { studentId: "s2", state: "present" }], nid);
    const after = [...second.keep, ...second.created];
    expect(after.filter((e) => e.studentId === "s1")).toHaveLength(1);
    expect(after.filter((e) => e.studentId === "s2")).toHaveLength(0);
    expect(second.removed).toHaveLength(2);
  });

  it("ne touche pas aux entrées d'un autre appel et ignore un élève marqué deux fois", () => {
    const other: AbsenceEntry = { id: "x", studentId: "s1", kind: "absence", origin: "appel", rollCallId: "rc0", start: "2026-12-14T07:00", end: "2026-12-14T08:00", status: "non_justifiee" };
    const r = applyRollCall([other], slot, [{ studentId: "s1", state: "absent" }, { studentId: "s1", state: "absent" }], nid);
    expect(r.keep).toEqual([other]);
    expect(r.created).toHaveLength(1);
  });

  it("une absence signalée par un parent reste en attente et n'est pas dupliquée par l'appel", () => {
    const parent = parentReportedAbsence({ id: "p1", studentId: "s1", start: "2026-12-14T00:00", end: "2026-12-14T23:59" });
    expect(parent.status).toBe("en_attente_justificatif");
    const r = applyRollCall([parent], slot, [{ studentId: "s1", state: "absent" }], nid);
    expect(r.created).toHaveLength(0);
    expect(r.keep[0].status).toBe("en_attente_justificatif");
  });

  it("compte les demi-journées non justifiées et applique le seuil paramétrable", () => {
    const e = (id: string, start: string, status: AbsenceEntry["status"] = "non_justifiee"): AbsenceEntry => ({ id, studentId: "s1", kind: "absence", origin: "appel", start, end: start, status });
    const list = [
      e("1", "2026-12-01T08:00"), e("2", "2026-12-01T10:00"), // même matinée
      e("3", "2026-12-01T14:00"), e("4", "2026-12-03T08:00"),
      e("5", "2026-12-04T08:00", "justifiee"), e("6", "2026-12-05T08:00", "en_attente_justificatif"),
      e("7", "2026-11-30T08:00"),
    ];
    const hd = unjustifiedHalfDays(list, "s1", "2026-12");
    expect(hd).toBe(3);
    expect(reachesReportThreshold(hd, 4)).toBe(false);
    expect(reachesReportThreshold(4, 4)).toBe(true);
  });

  it("donne l'état de l'appel pour le tableau de bord", () => {
    const c = { start: "2026-12-14T08:00", end: "2026-12-14T09:00" };
    expect(rollCallState(c, "2026-12-14T07:00")).toBe("a_venir");
    expect(rollCallState(c, "2026-12-14T08:30")).toBe("en_cours");
    expect(rollCallState(c, "2026-12-14T10:00")).toBe("non_fait");
    expect(rollCallState({ ...c, validatedAt: "2026-12-14T08:05" }, "2026-12-14T10:00")).toBe("fait");
    expect(rollCallState({ ...c, teacherAbsent: true }, "2026-12-14T10:00")).toBe("prof_absent");
    expect(rollCallState({ ...c, teacherAbsent: true, substituteId: "t2" }, "2026-12-14T10:00")).toBe("non_fait");
  });
});

describe("évaluation", () => {
  it("calcule la moyenne pondérée sur 20 avec barèmes et coefficients", () => {
    expect(weightedAverage([
      { value: 15, outOf: 20, coefficient: 1, status: "note" },
      { value: 8, outOf: 10, coefficient: 2, status: "note" },
      { value: null, outOf: 20, coefficient: 3, status: "absent" },
    ])).toBe(15.67);
    expect(weightedAverage([{ value: null, outOf: 20, coefficient: 1, status: "dispense" }])).toBeNull();
    expect(() => weightedAverage([{ value: 25, outOf: 20, coefficient: 1, status: "note" }])).toThrow();
  });

  it("convertit en note BI indicative sans toucher à la moyenne officielle", () => {
    const table = { "1": 0, "2": 7, "3": 10, "4": 12, "5": 14, "6": 16, "7": 18 };
    expect(indicativeBiGrade(15.67, table)).toBe(5);
    expect(indicativeBiGrade(19, table)).toBe(7);
    expect(indicativeBiGrade(3, table)).toBe(1);
  });

  it("fige un bulletin publié et versionne la correction", () => {
    let b = advanceBulletin({ version: 1, state: "provisoire" });
    b = advanceBulletin(b);
    expect(b.state).toBe("publie");
    expect(() => advanceBulletin(b)).toThrow(/figé/);
    const h = correctBulletin([b]);
    expect(h).toEqual([{ version: 1, state: "publie" }, { version: 2, state: "provisoire" }]);
  });

  it("alerte à partir de 3 devoirs le même jour pour une classe", () => {
    const hw = [
      { classId: "c1", dueDate: "2026-12-15", subject: "Maths" },
      { classId: "c1", dueDate: "2026-12-15", subject: "Français" },
      { classId: "c2", dueDate: "2026-12-15", subject: "SVT" },
    ];
    expect(workloadAlerts(hw, 3)).toEqual([]);
    expect(wouldOverload(hw, { classId: "c1", dueDate: "2026-12-15", subject: "HG" }, 3)).toBe(true);
    expect(workloadAlerts([...hw, { classId: "c1", dueDate: "2026-12-15", subject: "HG" }], 3)[0].count).toBe(3);
  });
});

describe("professeurs", () => {
  const teachers = [
    { id: "t1", subjects: ["Maths"], maxHours: 18 },
    { id: "t2", subjects: ["Maths"], maxHours: 18 },
    { id: "t3", subjects: ["Maths", "PC"], maxHours: 15 },
    { id: "t4", subjects: ["Français"], maxHours: 18 },
  ];
  it("propose un remplaçant de la même matière, libre sur le créneau, le moins chargé d'abord", () => {
    const res = proposeSubstitutes("t1", "Maths", { start: "10:00", end: "11:00" }, teachers, [{ staffId: "t2", start: "10:30", end: "11:30" }], [{ staffId: "t3", weeklyHours: 4 }]);
    expect(res.map((t) => t.id)).toEqual(["t3"]);
  });
  it("signale un dépassement de service", () => {
    expect(serviceOverload(teachers[2], [{ staffId: "t3", weeklyHours: 10 }, { staffId: "t3", weeklyHours: 6 }])).toEqual({ hours: 16, max: 15, over: true });
  });
});

describe("familles et confidentialité", () => {
  const base: GuardianLink = { personId: "m", residence: "principale", parentalAuthority: true, canSeeReports: true, canSeeGrades: true, canSeeAbsences: true, canSeeInvoices: true, canReceiveMessages: true, startsOn: "2020-01-01", endsOn: null };
  it("n'adresse un envoi qu'aux responsables actifs ayant le droit", () => {
    const links = [base, { ...base, personId: "p", canSeeReports: false }, { ...base, personId: "old", endsOn: "2025-06-30" }];
    expect(recipients(links, "bulletins", "2026-12-13")).toEqual(["m"]);
    expect(recipients(links, "absences", "2026-12-13")).toEqual(["m", "p"]);
  });
  it("avertit en cas de garde alternée ou de droits inégaux", () => {
    expect(custodyWarning([base, { ...base, personId: "p" }], "2026-12-13")).toBeNull();
    expect(custodyWarning([base, { ...base, personId: "p", residence: "alternee" }], "2026-12-13")).toMatch(/Garde alternée/);
    expect(custodyWarning([base, { ...base, personId: "p", canSeeInvoices: false }], "2026-12-13")).toMatch(/Droits différents/);
  });
  it("historise les consentements et n'envoie pas de SMS sans accord", () => {
    const ev = [
      { kind: "sms", granted: true, signedAt: "2026-06-01" },
      { kind: "sms", granted: false, signedAt: "2026-09-01" },
      { kind: "droit_image", granted: true, signedAt: "2026-09-01", expiresOn: "2026-10-01" },
    ];
    expect(canSendSms(ev, "2026-12-13")).toBe(false);
    expect(currentConsent(ev, "droit_image", "2026-12-13")).toBeNull();
    expect(canSendSms([], "2026-12-13")).toBe(false);
  });
  it("réserve la santé détaillée à l'administration", () => {
    expect(can("admin", "sante")).toBe(true);
    expect(can("comptabilite", "sante_alerte")).toBe(false);
    expect(can("professeur", "sante")).toBe(false);
    expect(can("professeur", "sante_alerte")).toBe(true);
    expect(can("parent", "vie_scolaire")).toBe(false);
  });
});
