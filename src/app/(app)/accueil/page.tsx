import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader, TableSkeleton } from "@/components/ui";
import { PublishedBulletins } from "@/components/published-bulletins";
import { DayNav, KindBadge, StateBadge, StatusBadge } from "@/components/attendance";
import { getViewer, type Viewer } from "@/lib/dal";
import { classOfStudent, schoolDayOverview, studentAttendance, teacherDay, studentDay } from "@/lib/data/attendance";
import { listPayers } from "@/lib/data/families";
import { absenceRightsOf, listStudents } from "@/lib/data/students";
import { hourLabel, isIsoDay, lastSchoolDay, longDay, today } from "@/lib/calendar";

export const metadata: Metadata = { title: "Accueil" };

type SP = PageProps<"/accueil">["searchParams"];

export default function Page(props: PageProps<"/accueil">) {
  return (
    <Suspense fallback={<><div className="skeleton mb-6 h-10 w-72" /><TableSkeleton rows={6} /></>}>
      <Home searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Home({ searchParams }: { searchParams: SP }) {
  const v = await getViewer();
  const sp = await searchParams;
  const day = isIsoDay(sp.date) ? sp.date : lastSchoolDay(today());
  return (
    <>
      {sp.refus && <div className="alert alert-warn mb-4" role="status"><b>!</b><span>Cette page n&apos;est pas accessible avec votre profil.</span></div>}
      {v.role === "admin" && <AdminHome day={day} sp={sp} />}
      {v.role === "professeur" && <TeacherHome v={v} day={day} />}
      {v.role === "eleve" && <StudentHome v={v} day={day} />}
      {v.role === "parent" && <ParentHome v={v} />}
      {v.role === "comptabilite" && <AccountingHome q={typeof sp.q === "string" ? sp.q : ""} />}
    </>
  );
}

const firstName = (v: Viewer) => v.displayName.split(" ")[0];

/* ------------------------------------------------------------------ */
/* Administration · CPE : la journée en un coup d'œil                  */
/* ------------------------------------------------------------------ */

const VUES = ["appels", "absents", "retards", "profs"] as const;
type Vue = (typeof VUES)[number];

async function AdminHome({ day, sp }: { day: string; sp: Awaited<SP> }) {
  const { slots, absentTeachers, students } = await schoolDayOverview(day);
  const vue: Vue = VUES.find((x) => x === sp.vue) ?? "appels";
  const all = sp.appels === "tous";

  const expected = slots.filter((x) => x.state !== "prof_absent");
  const done = expected.filter((x) => x.state === "fait").length;
  const missing = slots.filter((x) => x.state === "non_fait").length;
  const absents = students.filter((g) => g.kind === "absence");
  const retards = students.filter((g) => g.kind === "retard");
  const pending = (l: typeof students) => l.filter((g) => g.status === "non_justifiee" || g.status === "en_attente_justificatif").length;
  const uncovered = slots.filter((x) => x.state === "prof_absent");

  const href = (v: Vue, extra = "") => `/accueil?date=${day}&vue=${v}${extra}`;
  const week = `&semaine=${day}`;
  const teacherHref = (staffId: string) => `/emploi-du-temps?prof=${staffId}${week}&depuis=${vue}`;
  const person = "font-semibold text-accent hover:underline";

  return (
    <>
      <PageHeader title="Aujourd'hui">
        <DayNav day={day} base="/accueil" extra={`&vue=${vue}${all ? "&appels=tous" : ""}`} />
      </PageHeader>

      <nav aria-label="Indicateurs du jour" className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi href={href("appels")} active={vue === "appels"} label="Appels faits" value={`${done} / ${expected.length}`}
          sub={missing ? `${missing} non fait${missing > 1 ? "s" : ""}` : "Tous faits"} subTone={missing ? "text-danger" : "text-ok"} />
        <Kpi href={href("absents")} active={vue === "absents"} label="Élèves absents" value={absents.length}
          sub={`${pending(absents)} à justifier`} subTone={pending(absents) ? "text-warn" : undefined} />
        <Kpi href={href("retards")} active={vue === "retards"} label="Élèves en retard" value={retards.length}
          sub={`${pending(retards)} à justifier`} subTone={pending(retards) ? "text-warn" : undefined} />
        <Kpi href={href("profs")} active={vue === "profs"} label="Professeurs absents" value={absentTeachers.length}
          sub={`${uncovered.length} cours non assuré${uncovered.length > 1 ? "s" : ""}`} />
      </nav>

      {vue === "appels" && (() => {
        const shown = all ? slots : slots.filter((x) => x.state === "non_fait" || x.state === "en_cours");
        return (
          <Panel
            title="Appels"
            tools={<>
              <Link href={href("appels")} className={`badge no-underline ${all ? "badge-mu" : "badge-ac"}`}>À faire</Link>
              <Link href={href("appels", "&appels=tous")} className={`badge no-underline ${all ? "badge-ac" : "badge-mu"}`}>Tous ({slots.length})</Link>
            </>}
            empty={shown.length === 0 && (all ? "Aucun cours ce jour-là." : "Rien à signaler : tous les appels terminés sont faits.")}
          >
            <thead><tr><th>Heure</th><th>Classe</th><th>Professeur</th><th className="text-right">Appel</th></tr></thead>
            <tbody>
              {shown.map((x) => (
                <tr key={x.id}>
                  <td className="w-16 whitespace-nowrap text-muted">{hourLabel(x.startsAt)}</td>
                  <td><Link href={`/appel/${x.id}?date=${day}`} className="font-semibold">{x.className}</Link> <span className="text-muted">· {x.subject}</span></td>
                  <td><Link href={teacherHref(x.staffId)} className={person}>{x.teacher}</Link></td>
                  <td className="text-right"><StateBadge state={x.state} /></td>
                </tr>
              ))}
            </tbody>
          </Panel>
        );
      })()}

      {(vue === "absents" || vue === "retards") && (() => {
        const list = vue === "absents" ? absents : retards;
        const kind = vue === "absents" ? "absence" : "retard";
        return (
          <Panel
            title={vue === "absents" ? "Élèves absents" : "Élèves en retard"}
            tools={<Link className="text-sm" href={`/absences?du=${day}&au=${day}&type=${kind}&statut=tous`}>Justifier →</Link>}
            empty={list.length === 0 && (vue === "absents" ? "Aucun élève absent." : "Aucun retard.")}
          >
            <thead><tr><th>Classe</th><th>Élève</th><th>{vue === "absents" ? "Horaires" : "Cours"}</th><th className="text-right">Justification</th></tr></thead>
            <tbody>
              {list.map((g) => (
                <tr key={g.key}>
                  <td className="w-16 whitespace-nowrap text-muted">{g.classId ? <Link href={`/classes/${g.classId}`} className="text-muted">{g.className}</Link> : "—"}</td>
                  <td>
                    <Link href={`/eleves/${g.studentId}`} className={person}>{g.name}</Link>
                    {g.origins.includes("parent") && <span className="ml-2 text-xs text-muted">signalé par la famille</span>}
                  </td>
                  <td className="whitespace-nowrap text-muted">
                    {hourLabel(g.from)}–{hourLabel(g.to)}
                    {g.kind === "retard" && <span className="ml-2"><KindBadge kind={g.kind} minutes={g.minutesLate} /></span>}
                  </td>
                  <td className="text-right"><StatusBadge status={g.status} /></td>
                </tr>
              ))}
            </tbody>
          </Panel>
        );
      })()}

      {vue === "profs" && (
        <Panel title="Professeurs absents" empty={absentTeachers.length === 0 && "Aucun professeur absent."}>
          <thead><tr><th>Professeur</th><th>Motif</th><th>Cours non assurés</th></tr></thead>
          <tbody>
            {absentTeachers.map((t) => {
              const mine = uncovered.filter((x) => x.staffId === t.id);
              return (
                <tr key={t.id}>
                  <td><Link href={teacherHref(t.id)} className={person}>{t.name}</Link><div className="text-xs text-muted">{t.subjects.join(", ")}</div></td>
                  <td className="text-muted">{t.reason ?? "—"}</td>
                  <td className="text-muted">{mine.length ? mine.map((x) => `${hourLabel(x.startsAt)} ${x.className}`).join(" · ") : "Aucun ce jour-là"}</td>
                </tr>
              );
            })}
          </tbody>
        </Panel>
      )}
    </>
  );
}

function Kpi({ href, active, label, value, sub, subTone }: { href: string; active: boolean; label: string; value: React.ReactNode; sub: string; subTone?: string }) {
  return (
    <Link
      href={href}
      aria-current={active ? "true" : undefined}
      className={`card block p-4 no-underline transition hover:-translate-y-0.5 hover:border-accent ${active ? "border-accent ring-2 ring-accent/20" : ""}`}
    >
      <div className="text-xs font-semibold text-muted">{label}</div>
      <div className="mt-1 text-2xl font-bold tracking-tight text-ink">{value}</div>
      <div className={`text-xs ${subTone ?? "text-muted"}`}>{sub}</div>
    </Link>
  );
}

function Panel({ title, tools, empty, children }: { title: string; tools?: React.ReactNode; empty: string | false; children: React.ReactNode }) {
  return (
    <section>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <h2 className="h2">{title}</h2>
        {tools && <div className="ml-auto flex items-center gap-2">{tools}</div>}
      </div>
      <div className="card overflow-x-auto p-0">
        {empty ? <p className="p-4 text-sm text-muted">{empty}</p> : <table className="tbl">{children}</table>}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Professeur : ses cours du jour et les appels                         */
/* ------------------------------------------------------------------ */

async function TeacherHome({ v, day }: { v: Viewer; day: string }) {
  const slots = await teacherDay(v, day);
  const todo = slots.filter((x) => x.state === "non_fait" || x.state === "en_cours").length;
  return (
    <>
      <PageHeader title={`Bonjour ${firstName(v)}`}>
        <DayNav day={day} base="/accueil" />
      </PageHeader>
      <p className="mb-4 text-sm text-muted">
        {slots.length === 0 ? "Pas de cours ce jour-là." : `${slots.length} cours · ${todo ? `${todo} appel${todo > 1 ? "s" : ""} à faire` : "appels à jour"}`}
      </p>
      <div className="flex flex-col gap-2">
        {slots.map((x) => (
          <div key={x.id} className="card flex flex-wrap items-center gap-x-4 gap-y-2 p-4">
            <div className="w-24 font-semibold text-ink">{hourLabel(x.startsAt)}–{hourLabel(x.endsAt)}</div>
            <div className="min-w-0 flex-1">
              {x.classId ? <Link href={`/classes/${x.classId}`} className="font-semibold">{x.className}</Link> : <b className="text-ink">{x.className}</b>}
              <span className="text-muted"> · {x.subject}{x.room ? ` · ${x.room}` : ""}</span>
              {x.state === "fait" && (x.absents > 0 || x.retards > 0) && (
                <div className="text-xs text-muted">{x.absents} absent{x.absents > 1 ? "s" : ""} · {x.retards} retard{x.retards > 1 ? "s" : ""}</div>
              )}
            </div>
            <StateBadge state={x.state} />
            {x.takesRollCall && x.state !== "a_venir" && (
              <Link className={x.state === "fait" ? "btn-ghost" : "btn"} href={`/appel/${x.id}?date=${day}`}>
                {x.state === "fait" ? "Modifier l'appel" : "Faire l'appel"}
              </Link>
            )}
          </div>
        ))}
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Élève : ses cours du jour et ses absences                           */
/* ------------------------------------------------------------------ */

async function StudentHome({ v, day }: { v: Viewer; day: string }) {
  if (!v.studentId) return null;
  const cls = await classOfStudent(v.studentId);
  const [slots, att] = await Promise.all([studentDay(v.studentId, day), studentAttendance(v.studentId, "2026-09-01")]);
  const mine = att.groups.filter((g) => g.day === day);
  return (
    <>
      <PageHeader eyebrow={cls?.name} title={`Bonjour ${firstName(v)}`}>
        <DayNav day={day} base="/accueil" />
      </PageHeader>
      {mine.map((g) => (
        <div key={g.key} className="alert alert-warn mb-3"><b>!</b><span>{g.kind === "absence" ? "Absent(e)" : `En retard (${g.minutesLate} min)`} {longDay(day)} · <StatusBadge status={g.status} /></span></div>
      ))}
      <div className="flex flex-col gap-2">
        {slots.map((x) => (
          <div key={x.id} className="card flex flex-wrap items-center gap-x-4 gap-y-1 p-4">
            <div className="w-24 font-semibold text-ink">{hourLabel(x.startsAt)}–{hourLabel(x.endsAt)}</div>
            <div className="min-w-0 flex-1"><b className="text-ink">{x.subject === "Classe" ? "En classe" : x.subject}</b> <span className="text-muted">· {x.teacher}{x.room ? ` · ${x.room}` : ""}</span></div>
          </div>
        ))}
        {slots.length === 0 && <p className="text-sm text-muted">Pas de cours ce jour-là.</p>}
      </div>
      <Link href="/absences" className="card mt-6 flex flex-wrap items-center gap-4 p-4 no-underline hover:border-accent">
        <span className="h2">Mes absences</span>
        <span className="text-sm text-muted">{att.absenceHalfDays} demi-journée{att.absenceHalfDays > 1 ? "s" : ""} d&apos;absence · {att.retards} retard{att.retards > 1 ? "s" : ""} depuis la rentrée</span>
        <span className="ml-auto text-sm text-accent">Voir →</span>
      </Link>
      <div className="mt-4"><PublishedBulletins studentId={v.studentId} /></div>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Parent : ses enfants                                                */
/* ------------------------------------------------------------------ */

async function ParentHome({ v }: { v: Viewer }) {
  const [{ rows }, allowed] = await Promise.all([listStudents(v, {}), absenceRightsOf(v.personId ?? "")]);
  const atts = await Promise.all(rows.map((k) => (allowed.has(k.id) ? studentAttendance(k.id, "2026-09-01") : null)));
  return (
    <>
      <PageHeader title={`Bonjour ${firstName(v)}`} />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {rows.map((k, i) => {
          const a = atts[i];
          return (
            <Link key={k.id} href={`/eleves/${k.id}`} className="card flex flex-col gap-2 no-underline transition hover:border-accent">
              <div className="eyebrow">{k.className}</div>
              <div className="text-lg font-semibold text-ink">{k.firstNames} {k.lastName}</div>
              {a && <div className="text-sm text-muted">
                {a.absenceHalfDays} demi-journée{a.absenceHalfDays > 1 ? "s" : ""} d&apos;absence · {a.retards} retard{a.retards > 1 ? "s" : ""} depuis la rentrée
              </div>}
              {a && a.pending > 0 && <span className="badge badge-warn self-start">{a.pending} absence{a.pending > 1 ? "s" : ""} à justifier</span>}
            </Link>
          );
        })}
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Comptabilité : les familles payeuses                                */
/* ------------------------------------------------------------------ */

async function AccountingHome({ q }: { q: string }) {
  const payers = await listPayers(q);
  return (
    <>
      <PageHeader title="Familles">
        <span className="text-sm text-muted">{payers.length} responsable{payers.length > 1 ? "s" : ""} payeur{payers.length > 1 ? "s" : ""}</span>
      </PageHeader>
      <form className="mb-4 flex gap-2" role="search">
        <input className="input max-w-sm" name="q" defaultValue={q} placeholder="Nom du responsable ou de l'élève" aria-label="Rechercher" />
        <button className="btn" type="submit">Rechercher</button>
        {q && <Link href="/accueil" className="btn-ghost no-underline">Effacer</Link>}
      </form>
      <div className="card overflow-x-auto p-0">
        <table className="tbl">
          <thead><tr><th>Responsable payeur</th><th className="hidden md:table-cell">Contact</th><th>Élèves</th></tr></thead>
          <tbody>
            {payers.map((p) => (
              <tr key={p.personId}>
                <td className="font-semibold text-ink">{p.name}</td>
                <td className="hidden text-sm text-muted md:table-cell">{p.phone}<br />{p.email}</td>
                <td>
                  <ul className="flex flex-col gap-0.5">
                    {p.children.map((c) => (
                      <li key={c.id}>
                        <Link href={`/eleves/${c.id}`}>{c.name}</Link> <span className="text-muted">· {c.className}{c.share < 100 ? ` · part ${c.share} %` : ""}</span>
                      </li>
                    ))}
                  </ul>
                </td>
              </tr>
            ))}
            {payers.length === 0 && <tr><td colSpan={3} className="py-8 text-center text-muted">Aucun résultat.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
