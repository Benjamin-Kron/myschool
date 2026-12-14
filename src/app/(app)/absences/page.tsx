import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader, TableSkeleton } from "@/components/ui";
import { KindBadge, StatusBadge } from "@/components/attendance";
import { DecisionForm } from "@/components/decision-form";
import { getViewer, requireRole, type Viewer } from "@/lib/dal";
import { absenceGroups, studentAttendance, thresholdReport } from "@/lib/data/attendance";
import { addDays, hourLabel, isIsoDay, shortDay, today, weekday, WEEKDAY_SHORT } from "@/lib/calendar";

export const metadata: Metadata = { title: "Absences" };

const STATUSES = [
  ["a_traiter", "À traiter"],
  ["justifiee", "Justifiées"],
  ["refusee", "Refusées"],
  ["tous", "Toutes"],
] as const;
const KINDS = [["", "Absences et retards"], ["absence", "Absences"], ["retard", "Retards"]] as const;
const LIMIT = 150;

type SP = PageProps<"/absences">["searchParams"];

export default function Page(props: PageProps<"/absences">) {
  return (
    <Suspense fallback={<><div className="skeleton mb-6 h-10 w-72" /><TableSkeleton rows={10} /></>}>
      <Absences searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Absences({ searchParams }: { searchParams: SP }) {
  const v = await getViewer();
  requireRole(v, ["admin", "eleve"]);
  return v.role === "eleve" ? <Mine v={v} /> : <FollowUp searchParams={searchParams} />;
}

const dayLabel = (d: string) => `${WEEKDAY_SHORT[weekday(d) - 1]} ${shortDay(d)}`;

/* Élève : ses propres absences et retards. */
async function Mine({ v }: { v: Viewer }) {
  if (!v.studentId) return null;
  const a = await studentAttendance(v.studentId, "2026-09-01");
  return (
    <>
      <PageHeader title="Mes absences" />
      <p className="mb-4 text-sm text-muted">
        Depuis la rentrée : {a.absenceHalfDays} demi-journée{a.absenceHalfDays > 1 ? "s" : ""} d&apos;absence, dont {a.unjustifiedHalfDays} non justifiée{a.unjustifiedHalfDays > 1 ? "s" : ""} · {a.retards} retard{a.retards > 1 ? "s" : ""}.
      </p>
      <div className="card p-0">
        <table className="tbl">
          <tbody>
            {a.groups.map((g) => (
              <tr key={g.key}>
                <td className="whitespace-nowrap">{dayLabel(g.day)}</td>
                <td><KindBadge kind={g.kind} minutes={g.minutesLate} /></td>
                <td className="hidden text-muted sm:table-cell">{hourLabel(g.from)}–{hourLabel(g.to)}</td>
                <td className="text-right"><StatusBadge status={g.status} /></td>
              </tr>
            ))}
            {a.groups.length === 0 && <tr><td className="py-8 text-center text-muted">Aucune absence ni retard.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}

/* Administration · CPE : suivi des absences et retards. */
async function FollowUp({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const t = today();
  const to = isIsoDay(sp.au) ? sp.au : t;
  const from = isIsoDay(sp.du) ? sp.du : addDays(to, -30);
  const kind = sp.type === "absence" || sp.type === "retard" ? sp.type : undefined;
  const status = STATUSES.find(([k]) => k === sp.statut)?.[0] ?? "a_traiter";

  const [groups, report] = await Promise.all([
    absenceGroups({ from, to, kind, status: status === "a_traiter" || status === "tous" ? undefined : status, pendingOnly: status === "a_traiter" }),
    thresholdReport(t.slice(0, 7)),
  ]);
  const params = (patch: Record<string, string>) =>
    `/absences?${new URLSearchParams({ du: from, au: to, type: kind ?? "", statut: status, ...patch }).toString()}`;
  const back = params({});

  return (
    <>
      <PageHeader title="Absences et retards" />

      {report.students.length > 0 && (
        <div className="alert alert-ko mb-4" role="status">
          <b>!</b>
          <span>
            {report.threshold} demi-journées non justifiées ou plus ce mois-ci :{" "}
            {report.students.map((x, i) => (
              <span key={x.id}>{i > 0 && ", "}<Link href={`/eleves/${x.id}`}>{x.name}</Link> ({x.className}, {x.halfDays})</span>
            ))}
          </span>
        </div>
      )}

      <div className="mb-3 flex flex-wrap items-center gap-2">
        {STATUSES.map(([k, label]) => (
          <Link key={k} href={params({ statut: k })} className={`badge no-underline ${k === status ? "badge-ac" : "badge-mu"}`}>{label}</Link>
        ))}
        <span className="mx-1 text-line">|</span>
        {KINDS.map(([k, label]) => (
          <Link key={k} href={params({ type: k })} className={`badge no-underline ${k === (kind ?? "") ? "badge-ac" : "badge-mu"}`}>{label}</Link>
        ))}
        <form action="/absences" className="ml-auto flex items-center gap-2 text-sm text-muted">
          <input type="hidden" name="type" value={kind ?? ""} />
          <input type="hidden" name="statut" value={status} />
          Du <input className="input w-auto py-1" type="date" name="du" defaultValue={from} />
          au <input className="input w-auto py-1" type="date" name="au" defaultValue={to} />
          <button className="btn-ghost py-1" type="submit">OK</button>
        </form>
      </div>

      <div className="card overflow-x-auto p-0">
        <table className="tbl">
          <tbody>
            {groups.slice(0, LIMIT).map((g) => (
              <tr key={g.key}>
                <td className="w-24 whitespace-nowrap text-muted">{dayLabel(g.day)}</td>
                <td>
                  <Link href={`/eleves/${g.studentId}`} className="font-semibold">{g.name}</Link>
                  <div className="text-xs text-muted">
                    {g.className} · {hourLabel(g.from)}–{hourLabel(g.to)}{g.origins.includes("parent") ? " · signalée par la famille" : ""}{g.reason ? ` · ${g.reason}` : ""}
                  </div>
                </td>
                <td><KindBadge kind={g.kind} minutes={g.minutesLate} /></td>
                <td className="hidden md:table-cell"><StatusBadge status={g.status} /></td>
                <td><DecisionForm studentId={g.studentId} day={g.day} kind={g.kind} status={g.status} back={back} /></td>
              </tr>
            ))}
            {groups.length === 0 && <tr><td className="py-8 text-center text-muted">Rien à traiter sur cette période.</td></tr>}
          </tbody>
        </table>
      </div>
      {groups.length > LIMIT && <p className="mt-3 text-xs text-muted">{LIMIT} premières lignes sur {groups.length}. Réduisez la période.</p>}
      <p className="mt-3 text-xs text-muted">Du {shortDay(from)} au {shortDay(to)}.</p>
    </>
  );
}
