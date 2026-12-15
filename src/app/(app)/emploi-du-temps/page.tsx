import { Fragment, Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader, TableSkeleton } from "@/components/ui";
import { StateBadge } from "@/components/attendance";
import { getViewer, requireRole } from "@/lib/dal";
import { listClasses } from "@/lib/data/classes";
import { classOfStudent, weekTimetable, type SlotWithState, staffName } from "@/lib/data/attendance";
import { addDays, hourLabel, isIsoDay, lastSchoolDay, mondayOf, shortDay, today, WEEKDAY_SHORT } from "@/lib/calendar";

export const metadata: Metadata = { title: "Emploi du temps" };

export default function Page(props: PageProps<"/emploi-du-temps">) {
  return (
    <Suspense fallback={<><div className="skeleton mb-6 h-10 w-72" /><TableSkeleton rows={8} /></>}>
      <Timetable searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Timetable({ searchParams }: { searchParams: PageProps<"/emploi-du-temps">["searchParams"] }) {
  const v = await getViewer();
  requireRole(v, ["admin", "professeur", "eleve"]);
  const sp = await searchParams;
  const monday = mondayOf(isIsoDay(sp.semaine) ? sp.semaine : lastSchoolDay(today()));
  const admin = v.role === "admin";
  const classes = admin ? await listClasses(v) : [];
  const own = v.role === "eleve" && v.studentId ? await classOfStudent(v.studentId) : null;
  const classId = admin
    ? typeof sp.classe === "string" && classes.some((c) => c.id === sp.classe) ? sp.classe : classes.find((c) => c.name === "6e A")?.id ?? classes[0]?.id
    : own?.id;
  // Administration : l'emploi du temps d'un professeur (?prof=), sinon celui d'une classe.
  const profName = admin && typeof sp.prof === "string" ? await staffName(sp.prof) : null;
  const staffId = v.role === "professeur" ? v.staffId ?? undefined : profName ? (sp.prof as string) : undefined;
  const slots = await weekTimetable(v, monday, staffId ? { staffId } : v.role === "eleve" && v.studentId ? { studentId: v.studentId } : { classId });
  const mode = v.role === "eleve" ? "eleve" : staffId ? "prof" : "admin";

  const extra = !admin ? "" : profName ? `&prof=${staffId}` : classId ? `&classe=${classId}` : "";
  const href = (m: string) => `/emploi-du-temps?semaine=${m}${extra}`;
  // Second degré : toutes les heures de la grille, même vides (comme le prototype).
  const grid = slots.some((x) => SECONDARY_STARTS.includes(x.startsAt)) ? SECONDARY_STARTS : [];
  const starts = Array.from(new Set([...grid, ...slots.map((x) => x.startsAt)])).sort();
  const t = today();

  return (
    <>
      <PageHeader eyebrow={own?.name ?? profName ?? undefined} title="Emploi du temps" back={profName ? { href: `/accueil?date=${isIsoDay(sp.semaine) ? sp.semaine : lastSchoolDay(today())}&vue=${["appels", "absents", "retards", "profs"].includes(String(sp.depuis)) ? sp.depuis : "appels"}`, label: "Aujourd'hui" } : undefined}>
        {admin && !profName && (
          <form className="flex items-center gap-2" action="/emploi-du-temps">
            <input type="hidden" name="semaine" value={monday} />
            <select name="classe" defaultValue={classId} className="input w-auto" aria-label="Classe">
              {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <button className="btn-ghost" type="submit">Afficher</button>
          </form>
        )}
        <Link className="btn-ghost" href={href(addDays(monday, -7))} aria-label="Semaine précédente">←</Link>
        <span className="min-w-36 text-center text-sm font-semibold text-ink">Semaine du {shortDay(monday)}</span>
        <Link className="btn-ghost" href={href(addDays(monday, 7))} aria-label="Semaine suivante">→</Link>
        {monday !== mondayOf(lastSchoolDay(t)) && <Link className="btn-ghost" href={href(mondayOf(lastSchoolDay(t)))}>Cette semaine</Link>}
      </PageHeader>

      <div className="card overflow-x-auto p-0">
        <table className="w-full min-w-[720px] border-collapse text-sm">
          <thead>
            <tr>
              <th className="w-16 border-b border-line px-3 py-2 text-left text-[11px] font-semibold tracking-wider text-muted uppercase">Heure</th>
              {WEEKDAY_SHORT.map((d, i) => {
                const day = addDays(monday, i);
                return (
                  <th key={d} className={`border-b border-line px-2 py-2 text-left text-[11px] font-semibold tracking-wider uppercase ${day === t ? "text-accent" : "text-muted"}`}>
                    {d} {shortDay(day)}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {starts.map((start, i) => (
              <Fragment key={start}>
              {i > 0 && starts[i - 1] < "12:00" && start >= "12:00" && (
                <tr><td colSpan={6} className="border-b border-line bg-bg2/60 px-3 py-1 text-center text-[11px] font-semibold tracking-wider text-muted uppercase">Pause déjeuner</td></tr>
              )}
              <tr>
                <td className="border-b border-line px-3 py-2 align-top font-semibold whitespace-nowrap text-muted">{hourLabel(start)}</td>
                {WEEKDAY_SHORT.map((_, i) => {
                  const cell = slots.filter((x) => x.weekday === i + 1 && x.startsAt === start);
                  return (
                    <td key={i} className="border-b border-l border-line p-1.5 align-top">
                      <div className="flex flex-col gap-1.5">
                        {cell.map((x) => <Cell key={x.id} x={x} mode={mode} />)}
                      </div>
                    </td>
                  );
                })}
              </tr>
              </Fragment>
            ))}
            {!starts.length && (
              <tr><td colSpan={6} className="px-3 py-6 text-center text-muted">Aucune séance.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}

const SECONDARY_STARTS = ["08:00", "09:00", "10:00", "11:00", "14:00", "15:00", "16:00"];

function Cell({ x, mode }: { x: SlotWithState; mode: "prof" | "eleve" | "admin" }) {
  const staff = mode !== "eleve";
  const body = (
    <>
      <div className="flex items-start justify-between gap-1">
        <b className="text-ink">{mode === "prof" || x.groupId ? x.className : x.subject === "Classe" ? "En classe" : x.subject}</b>
        {staff && x.takesRollCall && x.state !== "a_venir" && <StateBadge state={x.state} />}
      </div>
      <div className="text-xs text-muted">
        {mode === "prof" ? x.subject : x.teacher}
        {x.room ? ` · ${x.room}` : ""}
      </div>
    </>
  );
  const cls = "block rounded-ctl border border-line bg-bg2/60 px-2 py-1.5 no-underline";
  if (staff && x.takesRollCall && x.state && x.state !== "a_venir") {
    return <Link className={`${cls} transition hover:border-accent`} href={`/appel/${x.id}?date=${x.day}`}>{body}</Link>;
  }
  return <div className={cls}>{body}</div>;
}
