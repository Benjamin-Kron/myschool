import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader, TableSkeleton } from "@/components/ui";
import { getViewer, requireRole } from "@/lib/dal";
import { listClasses } from "@/lib/data/classes";
import { listStudents } from "@/lib/data/students";
import { age } from "@/lib/format";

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
  requireRole(v, ["admin", "professeur", "comptabilite"]);
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : "";
  const classId = typeof sp.classe === "string" ? sp.classe : "";
  const [{ rows }, classes] = await Promise.all([
    listStudents(v, { q, classId: classId || undefined }),
    listClasses(v),
  ]);

  return (
    <>
      <PageHeader title="Élèves">
        <span className="text-sm text-muted">{rows.length} élève{rows.length > 1 ? "s" : ""}</span>
      </PageHeader>
      <form className="mb-4 flex flex-wrap gap-2" role="search">
        <input className="input max-w-xs" name="q" defaultValue={q} placeholder="Nom ou prénom" aria-label="Rechercher" />
        <select className="input w-auto" name="classe" defaultValue={classId} aria-label="Classe">
          <option value="">Toutes les classes</option>
          {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <button className="btn" type="submit">Rechercher</button>
        {(q || classId) && <Link href="/eleves" className="btn-ghost no-underline">Effacer</Link>}
      </form>
      <div className="card overflow-x-auto p-0">
        <table className="tbl">
          <thead>
            <tr><th>Élève</th><th>Classe</th><th className="hidden sm:table-cell">Âge</th><th></th></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td><Link href={`/eleves/${r.id}`} className="font-semibold">{r.lastName} {r.firstNames}</Link></td>
                <td>{r.className}</td>
                <td className="hidden tabular-nums text-muted sm:table-cell">{age(r.birthDate)} ans</td>
                <td><div className="flex flex-wrap gap-1">
                  {r.hasAlert && <span className="badge badge-ko" title="Alerte santé">Santé</span>}
                  {r.plans.map((p) => <span key={p} className="badge badge-warn">{p}</span>)}
                </div></td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={4} className="py-10 text-center text-muted">Aucun élève ne correspond.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
