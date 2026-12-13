import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader, Section, TableSkeleton, TrackBadge } from "@/components/ui";
import { getViewer } from "@/lib/dal";
import { getStudentFile } from "@/lib/data/students";
import { age, CONSENT, EXIT, fmtDate, fmtDateTime, GROUP_KIND, REGIME, RELATION, RESIDENCE } from "@/lib/format";
import { can } from "@/lib/rules/access";
import { HealthReveal } from "./health-reveal";

export const metadata: Metadata = { title: "Dossier élève" };

export default function Page(props: PageProps<"/eleves/[id]">) {
  return (
    <Suspense fallback={<><div className="skeleton mb-6 h-12 w-80" /><TableSkeleton rows={10} /></>}>
      <StudentFile params={props.params} />
    </Suspense>
  );
}

const yes = (b: boolean) => (b ? <span className="badge badge-ok">Oui</span> : <span className="badge badge-mu">Non</span>);

async function StudentFile({ params }: { params: PageProps<"/eleves/[id]">["params"] }) {
  const { id } = await params;
  const v = await getViewer();
  const f = await getStudentFile(v, id);
  const st = f.student;
  const isStaff = v.role !== "parent";

  return (
    <>
      <PageHeader back={{ href: "/eleves", label: v.role === "parent" ? "Mes enfants" : "Élèves" }} eyebrow={`${st.studentNumber} · ${f.className ?? "Sans classe"}`} title={<>{st.firstNames} {st.lastName}</>}>
        <TrackBadge code={f.trackCode} />
        {f.health?.hasAlert && <span className="badge badge-ko">Alerte santé</span>}
        {f.health?.plans.map((p) => <span key={p.kind} className="badge badge-warn">{p.kind}</span>)}
      </PageHeader>

      {f.custodyWarning && (
        <div className="alert alert-warn mb-4" role="status"><b>!</b><span>{f.custodyWarning}</span></div>
      )}

      <div className="grid gap-4 xl:grid-cols-2">
        <Section title="Identité">
          <dl className="kv">
            <dt>Nom, prénoms</dt><dd>{st.lastName} {st.firstNames}</dd>
            <dt>Naissance</dt><dd>{fmtDate(st.birthDate)} ({age(st.birthDate)} ans){st.birthPlace ? ` · ${st.birthPlace}` : ""}</dd>
            <dt>Sexe (état civil)</dt><dd>{st.sex}</dd>
            <dt>Nationalités</dt><dd>{st.nationalities.join(", ")}</dd>
            <dt>Langue maternelle</dt><dd>{st.motherTongue ?? "—"}</dd>
            <dt>Langues parlées</dt><dd>{st.languages.join(", ")}</dd>
            <dt>Entrée dans l&apos;établissement</dt><dd>{fmtDate(st.entryDate)}</dd>
            <dt>Statut</dt><dd className="capitalize">{st.status}</dd>
          </dl>
        </Section>

        <Section title={`Scolarité ${f.yearLabel}`}>
          <dl className="kv">
            <dt>Niveau</dt><dd>{f.levelLabel}</dd>
            <dt>Classe</dt><dd>{f.classId && isStaff ? <Link href={`/classes/${f.classId}`}>{f.className}</Link> : f.className ?? "—"}</dd>
            <dt>Parcours</dt><dd>{f.trackLabel ?? "Aucun (avant la 6e)"}</dd>
            <dt>Professeur principal</dt><dd>{f.mainTeacherFirst ? `${f.mainTeacherFirst} ${f.mainTeacherLast}` : "—"}</dd>
            <dt>Régime</dt><dd>{REGIME[f.enrollment.regime]}</dd>
            <dt>Autorisation de sortie</dt><dd>{EXIT[f.enrollment.exitAuthorization]}</dd>
            <dt>Redoublant</dt><dd>{f.enrollment.repeating ? "Oui" : "Non"}</dd>
            <dt>Inscription depuis le</dt><dd>{fmtDate(f.enrollment.startsOn)}</dd>
          </dl>
          {f.groups.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {f.groups.map((g) => <span key={g.name} className="badge badge-ac">{GROUP_KIND[g.kind]} · {g.name.replace(/^(LV2|Club) /, "")}</span>)}
            </div>
          )}
        </Section>

        <Section title={v.role === "parent" ? "Mon lien avec l'élève" : "Responsables"} aside={<span className="text-xs text-muted">Droits par responsable</span>}>
          <div className="flex flex-col gap-4">
            {f.guardians.map(({ link, person }) => (
              <div key={link.id} className="rounded-ctl border border-line p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <b className="text-ink">{person.civility} {person.firstName} {person.lastName}</b>
                  <span className="badge badge-mu">{RELATION[link.relationship]}</span>
                  <span className="badge badge-mu">Contact {link.contactOrder}</span>
                  {link.emergencyContact && <span className="badge badge-ac">Urgence</span>}
                  {!link.parentalAuthority && <span className="badge badge-ko">Sans autorité parentale</span>}
                  {link.residence !== "principale" && <span className="badge badge-warn">{RESIDENCE[link.residence]}</span>}
                </div>
                {(isStaff || v.personId === person.id) && (
                  <div className="mt-2 grid gap-x-4 text-sm text-muted sm:grid-cols-2">
                    <span>{person.mobilePhone}</span>
                    <span className="truncate">{person.email}</span>
                    <span>{person.occupation}</span>
                    <span>Langue : {person.commLanguage.toUpperCase()}</span>
                  </div>
                )}
                <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                  {([
                    ["Bulletins", link.canSeeReports], ["Notes", link.canSeeGrades], ["Absences", link.canSeeAbsences],
                    ["Factures", link.canSeeInvoices], ["Messages", link.canReceiveMessages], ["Peut récupérer", link.canPickUp],
                  ] as const).map(([label, ok]) => (
                    <span key={label} className={`badge ${ok ? "badge-ok" : "badge-mu line-through"}`}>{label}</span>
                  ))}
                  {link.isPayer && <span className="badge badge-ac">Payeur {link.payerSharePct ?? 100} %</span>}
                </div>
              </div>
            ))}
          </div>
          {f.siblings.length > 0 && (
            <p className="mt-3 text-sm text-muted">
              Fratrie : {f.siblings.map((s, i) => (
                <span key={s.id}>{i > 0 && ", "}<Link href={`/eleves/${s.id}`}>{s.firstNames}</Link> ({s.className})</span>
              ))}
            </p>
          )}
        </Section>

        <Section title="Consentements" aside={<span className="text-xs text-muted">Historisés, la décision la plus récente fait foi</span>}>
          <table className="tbl">
            <thead><tr><th>Consentement</th><th>État</th><th>Historique</th></tr></thead>
            <tbody>
              {f.consents.map((c) => (
                <tr key={c.kind}>
                  <td>{CONSENT[c.kind]}</td>
                  <td>{c.current === null ? <span className="badge badge-mu">Non recueilli</span> : yes(c.current)}</td>
                  <td className="text-xs text-muted">
                    {c.history.map((h) => `${h.granted ? "accordé" : "refusé"} le ${fmtDateTime(h.signedAt)}`).join(" · ")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>

        {f.health && (
          <Section title="Santé et accompagnement" aside={<span className="badge badge-ko">Confidentiel</span>}>
            {f.health.plans.length > 0 ? (
              <ul className="mb-4 flex flex-col gap-2">
                {f.health.plans.map((p) => (
                  <li key={p.kind} className="rounded-ctl bg-warn-soft px-3 py-2 text-sm">
                    <b className="text-warn">{p.kind}</b> depuis le {fmtDate(p.startsOn)} — {p.accommodations}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mb-4 text-sm text-muted">Aucun dispositif d&apos;accompagnement actif.</p>
            )}
            {f.health.hasAlert && !can(v.role, "sante") && (
              <div className="alert alert-ko mb-3"><b>!</b><span>Alerte santé : conduite à tenir auprès de l&apos;infirmerie.</span></div>
            )}
            {can(v.role, "sante") ? <HealthReveal studentId={st.id} /> : <p className="text-xs text-muted">Le détail médical est réservé à la direction et à l&apos;infirmerie.</p>}
          </Section>
        )}
      </div>
    </>
  );
}
