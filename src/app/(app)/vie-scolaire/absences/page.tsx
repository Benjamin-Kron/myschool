import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Kpi, PageHeader, Section, TableSkeleton } from "@/components/ui";
import { KindBadge, StatusBadge, VsTabs } from "@/components/attendance";
import { DecisionForm } from "@/components/decision-form";
import { getViewer, requireRole } from "@/lib/dal";
import { absenceGroups, ORIGIN_LABEL, thresholdReport } from "@/lib/data/attendance";
import { addDays, hourLabel, isIsoDay, shortDay, today, weekday, WEEKDAY_SHORT } from "@/lib/calendar";

const LIMIT = 150;

export const metadata: Metadata = { title: "Absences et retards" };

const STATUSES = [
  ["a_traiter", "À traiter"],
  ["tous", "Tous"],
  ["non_justifiee", "Non justifiées"],
  ["en_attente_justificatif", "En attente"],
  ["justifiee", "Justifiées"],
  ["refusee", "Refusées"],
] as const;

export default function Page(props: PageProps<"/vie-scolaire/absences">) {
  return (
    <Suspense fallback={<><div className="skeleton mb-6 h-10 w-72" /><TableSkeleton rows={10} /></>}>
      <FollowUp searchParams={props.searchParams} />
    </Suspense>
  );
}

async function FollowUp({ searchParams }: { searchParams: PageProps<"/vie-scolaire/absences">["searchParams"] }) {
  const v = await getViewer();
  requireRole(v, ["direction", "vie_scolaire"]);
  const sp = await searchParams;
  const t = today();
  const to = isIsoDay(sp.au) ? sp.au : t;
  const from = isIsoDay(sp.du) ? sp.du : addDays(to, -30);
  const kind = sp.type === "absence" || sp.type === "retard" ? sp.type : undefined;
  const status = STATUSES.find(([k]) => k === sp.statut)?.[0] ?? "a_traiter";

  const [groups, report] = await Promise.all([
    absenceGroups({ from, to, kind, status: ["a_traiter", "tous"].includes(status) ? undefined : status, pendingOnly: status === "a_traiter" }),
    thresholdReport(t.slice(0, 7)),
  ]);
  const all = await absenceGroups({ from, to });
  const absences = all.filter((g) => g.kind === "absence");
  const qs = new URLSearchParams({ du: from, au: to, ...(kind ? { type: kind } : {}), statut: status }).toString();
  const back = `/vie-scolaire/absences?${qs}`;
  const link = (patch: Record<string, string>) => `/vie-scolaire/absences?${new URLSearchParams({ du: from, au: to, ...(kind ? { type: kind } : {}), statut: status, ...patch }).toString()}`;

  return (
    <>
      <PageHeader eyebrow="Vie scolaire" title="Absences et retards" />
      <VsTabs current="suivi" />

      <div className="mb-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Absences sur la période" value={absences.length} hint="Élève × journée" />
        <Kpi label="Retards sur la période" value={all.length - absences.length} hint="Élève × journée" />
        <Kpi label="À traiter" value={all.filter((g) => g.status === "non_justifiee" || g.status === "en_attente_justificatif").length} hint="Non justifiées ou en attente de justificatif" tone="warn" />
        <Kpi label="Signalements du mois" value={report.students.length} hint={`Seuil : ${report.threshold} demi-journées non justifiées`} tone={report.students.length ? "ko" : "ok"} />
      </div>

      {report.students.length > 0 && (
        <div className="alert alert-ko mb-4" role="status">
          <b>!</b>
          <span>
            Seuil de {report.threshold} demi-journées non justifiées atteint ce mois-ci :{" "}
            {report.students.map((x, i) => (
              <span key={x.id}>{i > 0 && ", "}<Link href={`/eleves/${x.id}`}>{x.name}</Link> ({x.className}, {x.halfDays})</span>
            ))}
            .
          </span>
        </div>
      )}

      <Section title={`Du ${shortDay(from)} au ${shortDay(to)}`}>
        <form action="/vie-scolaire/absences" className="mb-4 flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-xs font-semibold text-muted">Du<input className="input py-1.5" type="date" name="du" defaultValue={from} /></label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-muted">Au<input className="input py-1.5" type="date" name="au" defaultValue={to} /></label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-muted">Type
            <select className="input py-1.5" name="type" defaultValue={kind ?? ""}>
              <option value="">Absences et retards</option>
              <option value="absence">Absences</option>
              <option value="retard">Retards</option>
            </select>
          </label>
          <input type="hidden" name="statut" value={status} />
          <button className="btn-ghost" type="submit">Filtrer</button>
        </form>
        <div className="mb-3 flex flex-wrap gap-1">
          {STATUSES.map(([k, label]) => (
            <Link key={k} href={link({ statut: k })} className={`badge no-underline ${k === status ? "badge-ac" : "badge-mu"}`}>{label}</Link>
          ))}
        </div>

        {groups.length === 0 ? (
          <p className="text-sm text-muted">Rien à afficher pour ces critères.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead><tr><th>Jour</th><th>Élève</th><th>Type</th><th className="hidden lg:table-cell">Origine</th><th>Statut</th><th className="text-right">Décision</th></tr></thead>
              <tbody>
                {groups.slice(0, LIMIT).map((g) => (
                  <tr key={g.key}>
                    <td className="whitespace-nowrap">{WEEKDAY_SHORT[weekday(g.day) - 1]} {shortDay(g.day)}</td>
                    <td>
                      <Link href={`/eleves/${g.studentId}`} className="font-semibold">{g.name}</Link>
                      <div className="text-xs text-muted">{g.className} · {hourLabel(g.from)}–{hourLabel(g.to)}{g.kind === "absence" ? ` · ${g.count} ${g.count > 1 ? "séances" : "séance"}` : ""}{g.reason ? ` · ${g.reason}` : ""}</div>
                    </td>
                    <td><KindBadge kind={g.kind} minutes={g.minutesLate} /></td>
                    <td className="hidden lg:table-cell text-xs">{g.origins.map((o) => ORIGIN_LABEL[o as keyof typeof ORIGIN_LABEL]).join(", ")}</td>
                    <td><StatusBadge status={g.status} /></td>
                    <td><DecisionForm studentId={g.studentId} day={g.day} kind={g.kind} status={g.status} back={back} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {groups.length > LIMIT && <p className="mt-3 text-xs text-muted">{LIMIT} premières lignes sur {groups.length} : réduisez la période ou filtrez par type.</p>}
          </div>
        )}
      </Section>
    </>
  );
}
