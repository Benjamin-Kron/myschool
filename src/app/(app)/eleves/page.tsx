import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader, TableSkeleton, TrackBadge } from "@/components/ui";
import { getViewer } from "@/lib/dal";
import { listClasses } from "@/lib/data/classes";
import { listStudents } from "@/lib/data/students";
import { age, REGIME } from "@/lib/format";

export const metadata: Metadata = { title: "Élèves" };

export default function Page(props: PageProps<"/eleves">) {
  return (
    <Suspense fallback={<><div className="skeleton mb-6 h-10 w-60" /><TableSkeleton /></>}>
      <StudentList searchParams={props.searchParams} />
    </Suspense>
  );
}

async function StudentList({ searchParams }: { searchParams: PageProps<"/eleves">["searchParams"] }) {
  const v = await getViewer();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : "";
  const classId = typeof sp.classe === "string" ? sp.classe : "";
  const [{ rows }, classes] = await Promise.all([
    listStudents(v, { q, classId: classId || undefined }),
    v.role === "parent" ? Promise.resolve([]) : listClasses(v),
  ]);

  return (
    <>
      <PageHeader eyebrow={v.role === "parent" ? "Famille" : "Dossiers"} title={v.role === "parent" ? "Mes enfants" : "Élèves"}>
        <span className="badge badge-mu">{rows.length} élève{rows.length > 1 ? "s" : ""}</span>
      </PageHeader>
      {v.role !== "parent" && (
        <form className="card mb-4 flex flex-wrap items-end gap-3 p-3" role="search">
          <label className="flex min-w-60 flex-1 flex-col gap-1 text-xs font-semibold text-muted">
            Rechercher
            <input className="input" name="q" defaultValue={q} placeholder="Nom, prénom ou numéro d'élève" />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-muted">
            Classe
            <select className="input" name="classe" defaultValue={classId}>
              <option value="">Toutes</option>
              {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <button className="btn" type="submit">Filtrer</button>
          {(q || classId) && <Link href="/eleves" className="btn-ghost no-underline">Effacer</Link>}
        </form>
      )}
      <div className="card overflow-x-auto p-0">
        <table className="tbl">
          <thead>
            <tr><th>Élève</th><th className="hidden md:table-cell">N°</th><th>Classe</th><th>Parcours</th><th className="hidden sm:table-cell">Âge</th><th className="hidden lg:table-cell">Régime</th><th>Suivi</th></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td><Link href={`/eleves/${r.id}`} className="font-semibold">{r.lastName} {r.firstNames}</Link></td>
                <td className="hidden tabular-nums text-muted md:table-cell">{r.number}</td>
                <td>{r.className}</td>
                <td><TrackBadge code={r.track} /></td>
                <td className="hidden tabular-nums sm:table-cell">{age(r.birthDate)} ans</td>
                <td className="hidden text-muted lg:table-cell">{REGIME[r.regime]}</td>
                <td><div className="flex flex-wrap gap-1">
                  {r.hasAlert && <span className="badge badge-ko" title="Alerte santé : voir l'infirmerie">Santé</span>}
                  {r.plans.map((p) => <span key={p} className="badge badge-warn">{p}</span>)}
                </div></td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={7} className="py-10 text-center text-muted">Aucun élève ne correspond.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
