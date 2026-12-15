import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader, Section, TableSkeleton } from "@/components/ui";
import { KindBadge, StatusBadge } from "@/components/attendance";
import { getViewer } from "@/lib/dal";
import { getStudentFile } from "@/lib/data/students";
import { studentAttendance } from "@/lib/data/attendance";
import { age, CONSENT, EXIT, fmtDate, REGIME, RELATION } from "@/lib/format";
import { hourLabel, weekday, WEEKDAY_SHORT } from "@/lib/calendar";
import { can } from "@/lib/rules/access";
import { HealthReveal } from "./health-reveal";
import { SchoolingTab } from "./schooling-tab";
import { GradesTab } from "./grades-tab";
import { BulletinTab } from "./bulletin-tab";
import { PublishedBulletins } from "@/components/published-bulletins";
import { listPeriods, pickPeriod } from "@/lib/data/grades";

export const metadata: Metadata = { title: "Dossier élève" };

export default function Page(props: PageProps<"/eleves/[id]">) {
  return (
    <Suspense fallback={<><div className="skeleton mb-6 h-12 w-80" /><TableSkeleton rows={10} /></>}>
      <StudentFile params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

const TABS = [["dossier", "Dossier"], ["scolarite", "Scolarité"], ["notes", "Notes"], ["bulletins", "Bulletins"]] as const;

const OK: Record<string, string> = {
  specialites: "Spécialités enregistrées.",
  groupes: "Groupes enregistrés.",
  inchange: "Aucun changement.",
  note: "Note enregistrée ; les moyennes sont à jour.",
  enregistre: "Bulletin enregistré.",
  valide: "Bulletin validé : son contenu est figé.",
  rouvert: "Bulletin rouvert : il repasse en provisoire.",
  publie: "Bulletin publié : visible par l'élève et sa famille.",
  correction: "Nouvelle version créée en provisoire ; la version publiée reste consultable.",
};

async function StudentFile({ params, searchParams }: { params: PageProps<"/eleves/[id]">["params"]; searchParams: PageProps<"/eleves/[id]">["searchParams"] }) {
  const { id } = await params;
  const sp = await searchParams;
  const v = await getViewer();
  const f = await getStudentFile(v, id);
  const st = f.student;
  const admin = v.role === "admin";
  const parent = v.role === "parent";
  const showAttendance = admin || v.role === "professeur" || (parent && f.guardians.some((g) => g.link.canSeeAbsences));
  const showConsents = admin || parent;
  const tab = admin ? (TABS.find(([k]) => k === sp.onglet)?.[0] ?? "dossier") : "dossier";
  const periods = tab === "notes" || tab === "bulletins" ? await listPeriods() : [];
  const period = pickPeriod(periods, sp.periode);
  // Bulletins publiés : l'élève lui-même, et les responsables qui ont accès aux bulletins.
  const showBulletins = v.role === "eleve" || (parent && f.guardians.some((g) => g.link.canSeeReports));
  const back = parent || v.role === "comptabilite" ? { href: "/accueil", label: parent ? "Mes enfants" : "Familles" } : { href: "/eleves", label: "Élèves" };

  return (
    <>
      <PageHeader back={back} eyebrow={f.className ?? "Sans classe"} title={<>{st.firstNames} {st.lastName}</>}>
        {f.health?.hasAlert && <span className="badge badge-ko">Alerte santé</span>}
        {f.health?.plans.map((p) => <span key={p.kind} className="badge badge-warn">{p.kind}</span>)}
      </PageHeader>

      {admin && f.custodyWarning && <div className="alert alert-warn mb-4" role="status"><b>!</b><span>{f.custodyWarning}</span></div>}

      {admin && (
        <nav aria-label="Onglets du dossier" className="mb-4 flex flex-wrap gap-1 border-b border-line">
          {TABS.map(([k, label]) => (
            <Link
              key={k}
              href={`/eleves/${st.id}${k === "dossier" ? "" : `?onglet=${k}`}`}
              aria-current={tab === k ? "page" : undefined}
              className={`-mb-px border-b-2 px-3 py-2 text-sm font-semibold no-underline ${tab === k ? "border-accent text-accent" : "border-transparent text-muted hover:text-ink"}`}
            >
              {label}
            </Link>
          ))}
        </nav>
      )}
      {typeof sp.erreur === "string" && <div className="alert alert-ko mb-4" role="alert"><b>!</b><span>{sp.erreur}</span></div>}
      {typeof sp.ok === "string" && (OK[sp.ok] || sp.ok === "classe") && (
        <div className="alert alert-ok mb-4" role="status">
          <b>✓</b>
          <span>{sp.ok === "classe" ? `Changement de classe enregistré : ${sp.classe} à partir du ${fmtDate(String(sp.le))}.` : OK[sp.ok]}</span>
        </div>
      )}

      {tab === "scolarite" && <SchoolingTab studentId={st.id} />}
      {(tab === "notes" || tab === "bulletins") && period && (tab === "notes"
        ? <GradesTab studentId={st.id} periods={periods} period={period} />
        : <BulletinTab studentId={st.id} periods={periods} period={period} />)}

      {tab === "dossier" && <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.3fr_1fr]">
        <div className="flex min-w-0 flex-col gap-4">
          {showBulletins && <PublishedBulletins studentId={st.id} />}
          {showAttendance && <Attendance studentId={st.id} yearStart={f.enrollment.startsOn} />}

          <Section title={parent ? "Vos coordonnées" : "Famille"}>
            <ul className="divide-y divide-line">
              {f.guardians.map(({ link, person }) => (
                <li key={link.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2 first:pt-0 last:pb-0">
                  <b className="text-ink">{person.firstName} {person.lastName}</b>
                  <span className="text-sm text-muted">{RELATION[link.relationship]}</span>
                  <span className="text-sm text-muted">{person.mobilePhone}</span>
                  <span className="truncate text-sm text-muted">{person.email}</span>
                  <span className="flex flex-wrap gap-1">
                    {link.residence === "alternee" && <span className="badge badge-warn">Garde alternée</span>}
                    {!link.parentalAuthority && admin && <span className="badge badge-ko">Sans autorité parentale</span>}
                    {!link.canPickUp && admin && <span className="badge badge-ko">Ne peut pas récupérer l&apos;enfant</span>}
                    {link.isPayer && (admin || v.role === "comptabilite") && <span className="badge badge-ac">Payeur {link.payerSharePct ?? 100} %</span>}
                  </span>
                </li>
              ))}
            </ul>
            {admin && f.siblings.length > 0 && (
              <p className="mt-3 text-sm text-muted">
                Fratrie : {f.siblings.map((s, i) => <span key={s.id}>{i > 0 && ", "}<Link href={`/eleves/${s.id}`}>{s.firstNames}</Link> ({s.className})</span>)}
              </p>
            )}
          </Section>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <Section title="Informations">
            <dl className="kv">
              <dt>Naissance</dt><dd>{fmtDate(st.birthDate)} ({age(st.birthDate)} ans)</dd>
              <dt>Classe</dt><dd>{f.classId && (admin || v.role === "professeur") ? <Link href={`/classes/${f.classId}`}>{f.className}</Link> : f.className ?? "—"}</dd>
              <dt>Professeur principal</dt><dd>{f.mainTeacherFirst ? `${f.mainTeacherFirst} ${f.mainTeacherLast}` : "—"}</dd>
              <dt>Régime</dt><dd>{REGIME[f.enrollment.regime]}</dd>
              {v.role !== "comptabilite" && <><dt>Sortie</dt><dd>{EXIT[f.enrollment.exitAuthorization]}</dd></>}
              {v.role !== "comptabilite" && <><dt>Langues</dt><dd>{st.languages.join(", ")}</dd></>}
              {admin && <><dt>N° élève</dt><dd>{st.studentNumber}</dd></>}
            </dl>
          </Section>

          {showConsents && (
            <Section title="Autorisations">
              <div className="flex flex-wrap gap-1.5">
                {f.consents.map((c) => (
                  <span key={c.kind} className={`badge ${c.current ? "badge-ok" : c.current === false ? "badge-ko" : "badge-mu"}`}>
                    {c.current ? "✓" : c.current === false ? "✗" : "?"} {CONSENT[c.kind]}
                  </span>
                ))}
              </div>
            </Section>
          )}

          {f.health && (f.health.plans.length > 0 || f.health.hasAlert || can(v.role, "sante")) && (
            <Section title="Santé et aménagements">
              {f.health.plans.map((p) => (
                <p key={p.kind} className="mb-2 text-sm"><b className="text-warn">{p.kind}</b> · {p.accommodations}</p>
              ))}
              {f.health.hasAlert && !can(v.role, "sante") && <p className="text-sm text-danger">Alerte santé : se renseigner auprès de la vie scolaire.</p>}
              {can(v.role, "sante") && <HealthReveal studentId={st.id} />}
            </Section>
          )}
        </div>
      </div>}
    </>
  );
}


async function Attendance({ studentId, yearStart }: { studentId: string; yearStart: string }) {
  const a = await studentAttendance(studentId, yearStart);
  return (
    <Section title="Absences et retards">
      <p className="mb-3 text-sm text-muted">
        Depuis la rentrée : <b className="text-ink">{a.absenceHalfDays}</b> demi-journée{a.absenceHalfDays > 1 ? "s" : ""} d&apos;absence
        {a.unjustifiedHalfDays > 0 && <>, dont <b className="text-danger">{a.unjustifiedHalfDays}</b> non justifiée{a.unjustifiedHalfDays > 1 ? "s" : ""}</>}
        {" · "}<b className="text-ink">{a.retards}</b> retard{a.retards > 1 ? "s" : ""}
      </p>
      {a.groups.length > 0 && (
        <div className="max-h-72 overflow-auto">
          <table className="tbl">
            <tbody>
              {a.groups.map((g) => (
                <tr key={g.key}>
                  <td className="whitespace-nowrap">{WEEKDAY_SHORT[weekday(g.day) - 1]} {fmtDate(g.day).slice(0, 5)}</td>
                  <td><KindBadge kind={g.kind} minutes={g.minutesLate} /></td>
                  <td className="hidden text-xs text-muted sm:table-cell">{hourLabel(g.from)}–{hourLabel(g.to)}{g.reason ? ` · ${g.reason}` : ""}</td>
                  <td className="text-right"><StatusBadge status={g.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Section>
  );
}
