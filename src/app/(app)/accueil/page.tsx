import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Kpi, PageHeader, TableSkeleton } from "@/components/ui";
import { getViewer } from "@/lib/dal";
import { schoolStats, teacherOverview } from "@/lib/data/classes";
import { listStudents } from "@/lib/data/students";
import { ROLE_LABEL } from "@/lib/rules/access";
import { serviceOverload } from "@/lib/rules/staffing";
import { teacherDay } from "@/lib/data/attendance";
import { DayNav, StateBadge } from "@/components/attendance";
import { hourLabel, isIsoDay, lastSchoolDay, mondayOf, today } from "@/lib/calendar";

export const metadata: Metadata = { title: "Accueil" };

export default function Page(props: PageProps<"/accueil">) {
  return (
    <Suspense fallback={<><div className="skeleton mb-6 h-10 w-72" /><TableSkeleton rows={4} /></>}>
      <Dashboard searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Dashboard({ searchParams }: { searchParams: PageProps<"/accueil">["searchParams"] }) {
  const v = await getViewer();
  const sp = await searchParams;
  const day = isIsoDay(sp.date) ? sp.date : lastSchoolDay(today());
  return (
    <>
      <PageHeader eyebrow={ROLE_LABEL[v.role]} title={`Bonjour ${v.displayName.split(" ")[0]}`} />
      {sp.refus && <div className="alert alert-warn mb-4" role="status"><b>!</b><span>Cette page n&apos;est pas accessible avec votre profil.</span></div>}
      {v.role === "professeur" ? <TeacherHome day={day} /> : v.role === "parent" ? <ParentHome /> : <SchoolHome />}
    </>
  );
}

async function SchoolHome() {
  const v = await getViewer();
  const st = await schoolStats();
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Kpi label="Élèves inscrits" value={st.students} hint={`${st.classes} classes · PS → Terminale`} tone="ac" />
      <Kpi label="Parcours" value={<span><span className="text-bi">{st.bi}</span> <span className="text-base text-muted">BI</span> · <span className="text-bf">{st.bfi}</span> <span className="text-base text-muted">BFI</span></span>} hint="À partir de la 6e" />
      <Kpi label="Enseignants" value={st.teachers} hint="Premier et second degré" />
      {v.role !== "comptabilite" && <Kpi label="Alertes santé" value={st.health_alerts} hint={`${st.plans} dispositifs PAI, PAP ou PPS actifs`} tone="warn" />}
      <Kpi label="Gardes alternées" value={st.shared_custody} hint="Avertissement avant tout envoi" />
      <Kpi label="Sans accord SMS" value={st.no_sms} hint="Aucun SMS ne leur sera envoyé" tone="ko" />
    </div>
  );
}

async function TeacherHome({ day }: { day: string }) {
  const v = await getViewer();
  const [o, slots] = await Promise.all([teacherOverview(v), teacherDay(v, day)]);
  if (!o) return null;
  const load = serviceOverload({ id: o.me.id, subjects: o.me.subjects, maxHours: o.me.maxHours }, o.rows.map((r) => ({ staffId: o.me.id, weeklyHours: r.hours })));
  const todo = slots.filter((x) => x.state === "non_fait" || x.state === "en_cours");
  const isToday = day === today();
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-4">
      <Kpi label={isToday ? "Cours aujourd'hui" : "Cours ce jour"} value={slots.length} hint={slots.length ? `${hourLabel(slots[0].startsAt)} → ${hourLabel(slots[slots.length - 1].endsAt)}` : "Pas de cours"} tone="ac" />
      <Kpi label="Appels à faire" value={todo.length} hint={todo.length ? "Séances commencées ou terminées sans appel" : "Tout est à jour"} tone={todo.length ? "ko" : "ok"} />
      <Kpi label="Service hebdomadaire" value={`${load.hours} h`} hint={load.max ? `Maximum ${load.max} h` : undefined} tone={load.over ? "ko" : undefined} />
      <Kpi label="Professeur principal" value={o.mainOf.map((c) => c.name).join(", ") || "—"} hint={o.me.subjects.join(", ")} />

      <section className="card min-w-0 lg:col-span-4">
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <h2 className="h2">Cours du jour</h2>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <DayNav day={day} base="/accueil" />
            <Link className="btn-ghost" href={`/emploi-du-temps?semaine=${mondayOf(day)}`}>Emploi du temps</Link>
          </div>
        </div>
        {slots.length === 0 ? (
          <p className="text-sm text-muted">Aucun cours {isToday ? "aujourd'hui" : "ce jour-là"}.</p>
        ) : (
          <table className="tbl">
            <thead><tr><th>Heure</th><th>Cours</th><th className="hidden sm:table-cell">Salle</th><th className="hidden sm:table-cell">Appel</th><th className="text-right"><span className="sm:hidden">Appel</span><span className="hidden sm:inline">Action</span></th></tr></thead>
            <tbody>
              {slots.map((x) => (
                <tr key={x.id}>
                  <td className="font-semibold whitespace-nowrap">{hourLabel(x.startsAt)}–{hourLabel(x.endsAt)}</td>
                  <td><Link href={`/classes/${x.classId}`}>{x.className}</Link> <span className="text-muted">· {x.subject}</span></td>
                  <td className="hidden sm:table-cell">{x.room ?? "—"}</td>
                  <td className="hidden sm:table-cell">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <StateBadge state={x.state} />
                      {x.state === "fait" && (x.absents > 0 || x.retards > 0) && <span className="text-xs text-muted">{x.absents} abs. · {x.retards} ret.</span>}
                    </div>
                  </td>
                  <td className="text-right">
                    <div className="mb-1 sm:hidden"><StateBadge state={x.state} /></div>
                    {x.takesRollCall && x.state !== "a_venir" && (
                      <Link className={x.state === "fait" ? "btn-ghost" : "btn"} href={`/appel/${x.id}?date=${day}`}>{x.state === "fait" ? "Modifier" : "Faire l'appel"}</Link>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <div className="card min-w-0 lg:col-span-4">
        <h2 className="h2 mb-3">Mes enseignements</h2>
        <table className="tbl">
          <thead><tr><th>Classe</th><th>Matière</th><th>Heures / semaine</th></tr></thead>
          <tbody>
            {o.rows.map((r) => (
              <tr key={r.classId + r.subject}>
                <td><Link href={`/classes/${r.classId}`}>{r.className}</Link></td>
                <td>{r.subject}</td>
                <td>{r.hours} h</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

async function ParentHome() {
  const v = await getViewer();
  const { rows } = await listStudents(v, {});
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {rows.map((k) => (
        <Link key={k.id} href={`/eleves/${k.id}`} className="card no-underline transition hover:border-accent">
          <div className="eyebrow">{k.className}</div>
          <div className="text-lg font-semibold text-ink">{k.firstNames} {k.lastName}</div>
          <div className="text-sm text-muted">Voir le dossier, les responsables et les consentements</div>
        </Link>
      ))}
    </div>
  );
}
