import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Kpi, PageHeader, TableSkeleton } from "@/components/ui";
import { getViewer } from "@/lib/dal";
import { schoolStats, teacherOverview } from "@/lib/data/classes";
import { listStudents } from "@/lib/data/students";
import { ROLE_LABEL } from "@/lib/rules/access";
import { serviceOverload } from "@/lib/rules/staffing";

export const metadata: Metadata = { title: "Accueil" };

export default function Page() {
  return (
    <Suspense fallback={<><div className="skeleton mb-6 h-10 w-72" /><TableSkeleton rows={4} /></>}>
      <Dashboard />
    </Suspense>
  );
}

async function Dashboard() {
  const v = await getViewer();
  return (
    <>
      <PageHeader eyebrow={ROLE_LABEL[v.role]} title={`Bonjour ${v.displayName.split(" ")[0]}`} />
      {v.role === "professeur" ? <TeacherHome /> : v.role === "parent" ? <ParentHome /> : <SchoolHome />}
      <div className="alert alert-info mt-6">
        <span aria-hidden>→</span>
        <span>Prochain jalon : appel par créneau, absences et justificatifs, tableau de bord vie scolaire, import CSV des élèves et des classes.</span>
      </div>
    </>
  );
}

async function SchoolHome() {
  const v = await getViewer();
  const st = await schoolStats(v);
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

async function TeacherHome() {
  const v = await getViewer();
  const o = await teacherOverview(v);
  if (!o) return null;
  const load = serviceOverload({ id: o.me.id, subjects: o.me.subjects, maxHours: o.me.maxHours }, o.rows.map((r) => ({ staffId: o.me.id, weeklyHours: r.hours })));
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Kpi label="Service hebdomadaire" value={`${load.hours} h`} hint={load.max ? `Maximum ${load.max} h` : undefined} tone={load.over ? "ko" : "ok"} />
      <Kpi label="Classes" value={new Set(o.rows.map((r) => r.classId)).size} hint={o.me.subjects.join(", ")} />
      <Kpi label="Professeur principal" value={o.mainOf.map((c) => c.name).join(", ") || "—"} />
      <div className="card lg:col-span-3">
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
