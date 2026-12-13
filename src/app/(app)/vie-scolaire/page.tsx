import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Kpi, PageHeader, Section, TableSkeleton } from "@/components/ui";
import { DayNav, KindBadge, StateBadge, StatusBadge, VsTabs } from "@/components/attendance";
import { DecisionForm } from "@/components/decision-form";
import { getViewer, requireRole } from "@/lib/dal";
import { ORIGIN_LABEL, schoolDayOverview } from "@/lib/data/attendance";
import { hourLabel, isIsoDay, lastSchoolDay, today } from "@/lib/calendar";
import type { RollCallState } from "@/lib/rules/absences";

export const metadata: Metadata = { title: "Vie scolaire" };

const FILTERS: { key: string; label: string; match: (s: RollCallState | null) => boolean }[] = [
  { key: "tous", label: "Tous", match: () => true },
  { key: "non_faits", label: "Non faits", match: (s) => s === "non_fait" },
  { key: "en_cours", label: "En cours", match: (s) => s === "en_cours" },
  { key: "a_venir", label: "À venir", match: (s) => s === "a_venir" },
  { key: "faits", label: "Faits", match: (s) => s === "fait" },
  { key: "prof_absent", label: "Sans professeur", match: (s) => s === "prof_absent" },
];

export default function Page(props: PageProps<"/vie-scolaire">) {
  return (
    <Suspense fallback={<><div className="skeleton mb-6 h-10 w-72" /><TableSkeleton rows={10} /></>}>
      <Dashboard searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Dashboard({ searchParams }: { searchParams: PageProps<"/vie-scolaire">["searchParams"] }) {
  const v = await getViewer();
  requireRole(v, ["direction", "vie_scolaire"]);
  const sp = await searchParams;
  const day = isIsoDay(sp.date) ? sp.date : lastSchoolDay(today());
  const filter = FILTERS.find((f) => f.key === sp.appels) ?? FILTERS[0];
  const { slots, absentTeachers, students } = await schoolDayOverview(day);

  const count = (st: RollCallState) => slots.filter((x) => x.state === st).length;
  const expected = slots.length - count("prof_absent");
  const done = count("fait");
  const pct = expected ? Math.round((done / expected) * 100) : 0;
  const absents = students.filter((g) => g.kind === "absence");
  const lates = students.filter((g) => g.kind === "retard");
  const back = `/vie-scolaire?date=${day}${sp.appels ? `&appels=${sp.appels}` : ""}`;
  const shown = slots.filter((x) => filter.match(x.state));

  return (
    <>
      <PageHeader eyebrow="Vie scolaire" title="Tableau de bord du jour">
        <DayNav day={day} base="/vie-scolaire" />
      </PageHeader>
      <VsTabs current="jour" />

      <div className="mb-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <div className="card flex flex-col justify-between gap-2 p-4">
          <div className="text-xs font-semibold text-muted">Appels faits</div>
          <div className="text-3xl font-bold tracking-tight text-ok">{done} <span className="text-base text-muted">/ {expected}</span></div>
          <div className="h-1.5 overflow-hidden rounded-full bg-line" aria-hidden><div className="h-full rounded-full bg-ok" style={{ width: `${pct}%` }} /></div>
          <div className="text-xs text-muted">{pct} % des appels attendus</div>
        </div>
        <Kpi label="Appels non faits" value={count("non_fait")} hint="Cours terminés sans appel" tone={count("non_fait") ? "ko" : "ok"} />
        <Kpi label="En cours ou à venir" value={count("en_cours") + count("a_venir")} hint={`${count("en_cours")} en cours`} />
        <Kpi label="Élèves absents ou en retard" value={absents.length + lates.length} hint={`${absents.length} absents · ${lates.length} en retard`} tone="warn" />
        <Kpi label="Professeurs absents" value={absentTeachers.length} hint={`${count("prof_absent")} cours à remplacer`} tone={absentTeachers.length ? "warn" : undefined} />
      </div>

      <div className="grid grid-cols-1 gap-4 2xl:grid-cols-[1.2fr_1fr]">
        <Section
          title="Appels du jour"
          aside={
            <div className="flex flex-wrap gap-1">
              {FILTERS.map((f) => (
                <Link key={f.key} href={`/vie-scolaire?date=${day}&appels=${f.key}`} className={`badge no-underline ${f.key === filter.key ? "badge-ac" : "badge-mu"}`}>
                  {f.label} {f.key !== "tous" && `(${slots.filter((x) => f.match(x.state)).length})`}
                </Link>
              ))}
            </div>
          }
        >
          <div className="max-h-[560px] overflow-auto">
            <table className="tbl">
              <thead className="sticky top-0 bg-card"><tr><th>Heure</th><th>Classe</th><th className="hidden md:table-cell">Matière</th><th className="hidden sm:table-cell">Professeur</th><th>Statut</th></tr></thead>
              <tbody>
                {shown.map((x) => (
                  <tr key={x.id}>
                    <td className="whitespace-nowrap">{hourLabel(x.startsAt)}</td>
                    <td><Link href={`/appel/${x.id}?date=${day}`}>{x.className}</Link></td>
                    <td className="hidden md:table-cell">{x.subject}</td>
                    <td className="hidden sm:table-cell">{x.teacher}</td>
                    <td>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <StateBadge state={x.state} />
                        {x.state === "fait" && (x.absents > 0 || x.retards > 0) && <span className="text-xs text-muted">{x.absents} A · {x.retards} R</span>}
                      </div>
                    </td>
                  </tr>
                ))}
                {!shown.length && <tr><td colSpan={5} className="text-center text-muted">Aucun appel dans cette catégorie.</td></tr>}
              </tbody>
            </table>
          </div>
        </Section>

        <div className="flex flex-col gap-4">
          <Section title="Élèves absents ou en retard" aside={<Link href="/vie-scolaire/absences" className="text-sm">Suivi complet →</Link>}>
            {students.length === 0 ? (
              <p className="text-sm text-muted">Aucune absence ni retard ce jour.</p>
            ) : (
              <div className="max-h-[560px] overflow-auto">
                <table className="tbl">
                  <thead className="sticky top-0 bg-card"><tr><th>Élève</th><th>Type</th><th>Statut</th><th className="text-right">Décision</th></tr></thead>
                  <tbody>
                    {students.map((g) => (
                      <tr key={g.key}>
                        <td>
                          <Link href={`/eleves/${g.studentId}`} className="font-semibold">{g.name}</Link>
                          <div className="text-xs text-muted">
                            {g.className} · {hourLabel(g.from)}–{hourLabel(g.to)}{g.kind === "absence" ? ` · ${g.count} ${g.count > 1 ? "séances" : "séance"}` : ""}
                            {g.origins.includes("parent") ? ` · ${ORIGIN_LABEL.parent}` : ""}
                            {g.reason ? ` · ${g.reason}` : ""}
                          </div>
                        </td>
                        <td><KindBadge kind={g.kind} minutes={g.minutesLate} /></td>
                        <td><StatusBadge status={g.status} /></td>
                        <td><DecisionForm studentId={g.studentId} day={g.day} kind={g.kind} status={g.status} back={back} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Section>

          <Section title="Professeurs absents">
            {absentTeachers.length === 0 ? (
              <p className="text-sm text-muted">Aucun professeur absent.</p>
            ) : (
              <table className="tbl">
                <thead><tr><th>Professeur</th><th>Matière</th><th>Motif</th><th>Cours</th></tr></thead>
                <tbody>
                  {absentTeachers.map((t) => (
                    <tr key={t.id}>
                      <td className="font-semibold">{t.name}</td>
                      <td>{t.subjects.join(", ")}</td>
                      <td>{t.reason ?? "—"}</td>
                      <td>{slots.filter((x) => x.staffId === t.id).length}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Section>
        </div>
      </div>
    </>
  );
}
