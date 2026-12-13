import { Fragment, Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader, TableSkeleton } from "@/components/ui";
import { StateBadge } from "@/components/attendance";
import { getViewer, requireRole } from "@/lib/dal";
import { listClasses } from "@/lib/data/classes";
import { weekTimetable, type SlotWithState } from "@/lib/data/attendance";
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
  requireRole(v, ["professeur", "direction", "vie_scolaire"]);
  const sp = await searchParams;
  const monday = mondayOf(isIsoDay(sp.semaine) ? sp.semaine : lastSchoolDay(today()));
  const classes = v.role === "professeur" ? [] : await listClasses(v);
  const classId = typeof sp.classe === "string" && classes.some((c) => c.id === sp.classe) ? sp.classe : classes.find((c) => c.name === "6e A")?.id ?? classes[0]?.id;
  const slots = await weekTimetable(v, monday, v.role === "professeur" ? { staffId: v.staffId ?? undefined } : { classId });

  const extra = classId && v.role !== "professeur" ? `&classe=${classId}` : "";
  const href = (m: string) => `/emploi-du-temps?semaine=${m}${extra}`;
  // Second degré : toutes les heures de la grille, même vides (comme le prototype).
  const grid = slots.some((x) => SECONDARY_STARTS.includes(x.startsAt)) ? SECONDARY_STARTS : [];
  const starts = Array.from(new Set([...grid, ...slots.map((x) => x.startsAt)])).sort();
  const t = today();
  const hours = slots.reduce((n, x) => n + minutes(x.endsAt) - minutes(x.startsAt), 0) / 60;

  return (
    <>
      <PageHeader eyebrow={v.role === "professeur" ? "Mon emploi du temps" : "Emploi du temps de classe"} title={`Semaine du ${shortDay(monday)} au ${shortDay(addDays(monday, 4))}`}>
        <Link className="btn-ghost" href={href(addDays(monday, -7))} aria-label="Semaine précédente">← Semaine précédente</Link>
        {monday !== mondayOf(t) && <Link className="btn-ghost" href={href(mondayOf(lastSchoolDay(t)))}>Cette semaine</Link>}
        <Link className="btn-ghost" href={href(addDays(monday, 7))} aria-label="Semaine suivante">Semaine suivante →</Link>
      </PageHeader>

      {v.role !== "professeur" && (
        <form className="mb-4 flex flex-wrap items-center gap-2" action="/emploi-du-temps">
          <input type="hidden" name="semaine" value={monday} />
          <label className="text-sm font-semibold text-muted" htmlFor="classe">Classe</label>
          <select id="classe" name="classe" defaultValue={classId} className="input w-auto">
            {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <button className="btn-ghost" type="submit">Afficher</button>
        </form>
      )}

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
                        {cell.map((x) => <Cell key={x.id} x={x} teacherView={v.role === "professeur"} />)}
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
      <p className="mt-3 text-xs text-muted">
        {slots.length} séances · {hours} h par semaine. Cliquez sur une séance passée ou en cours pour faire ou modifier l&apos;appel.
      </p>
    </>
  );
}

const SECONDARY_STARTS = ["08:00", "09:00", "10:00", "11:00", "14:00", "15:00", "16:00"];

const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

function Cell({ x, teacherView }: { x: SlotWithState; teacherView: boolean }) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-1">
        <b className="text-ink">{teacherView ? x.className : x.subject}</b>
        {x.takesRollCall && x.state !== "a_venir" && <StateBadge state={x.state} />}
      </div>
      <div className="text-xs text-muted">
        {teacherView ? x.subject : x.teacher}
        {x.room ? ` · ${x.room}` : ""}
      </div>
      <div className="text-[11px] text-muted">{hourLabel(x.startsAt)}–{hourLabel(x.endsAt)}</div>
    </>
  );
  const cls = "block rounded-ctl border border-line bg-bg2/60 px-2 py-1.5 no-underline";
  if (x.takesRollCall && x.state && x.state !== "a_venir") {
    return <Link className={`${cls} transition hover:border-accent`} href={`/appel/${x.id}?date=${x.day}`}>{body}</Link>;
  }
  return <div className={cls}>{body}</div>;
}
