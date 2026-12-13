import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader, TableSkeleton } from "@/components/ui";
import { getViewer, requireRole } from "@/lib/dal";
import { listClasses } from "@/lib/data/classes";

export const metadata: Metadata = { title: "Classes" };

const STAGE: Record<string, string> = { maternelle: "Maternelle", elementaire: "Élémentaire", college: "Collège", lycee: "Lycée" };

export default function Page() {
  return (
    <Suspense fallback={<><div className="skeleton mb-6 h-10 w-60" /><TableSkeleton /></>}>
      <Classes />
    </Suspense>
  );
}

async function Classes() {
  const v = await getViewer();
  requireRole(v, ["direction", "vie_scolaire", "infirmerie", "comptabilite", "professeur"]);
  const classes = await listClasses(v);
  const stages = [...new Set(classes.map((c) => c.stage))];
  return (
    <>
      <PageHeader eyebrow="Structure" title={v.role === "professeur" ? "Mes classes" : "Classes"}>
        <span className="badge badge-mu">{classes.length} classes</span>
      </PageHeader>
      <div className="flex flex-col gap-6">
        {stages.map((stage) => (
          <section key={stage}>
            <h2 className="eyebrow mb-2">{STAGE[stage]}</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {classes.filter((c) => c.stage === stage).map((c) => (
                <Link key={c.id} href={`/classes/${c.id}`} className="card flex flex-col gap-2 p-4 no-underline transition hover:-translate-y-0.5 hover:border-accent">
                  <div className="flex items-center gap-2">
                    <b className="text-lg text-ink">{c.name}</b>
                    <span className="ml-auto text-sm font-semibold text-muted tabular-nums">{c.size} élèves</span>
                  </div>
                  <div className="text-sm text-muted">{c.mainTeacher ?? "—"} · salle {c.room}</div>
                  <div className="flex flex-wrap gap-1">
                    {c.bfi > 0 && <span className="badge badge-bf">BFI {c.bfi}</span>}
                    {c.bi > 0 && <span className="badge badge-bi">BI {c.bi}</span>}
                    {v.role !== "comptabilite" && c.alerts > 0 && <span className="badge badge-ko">{c.alerts} alerte{c.alerts > 1 ? "s" : ""} santé</span>}
                  </div>
                </Link>
              ))}
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
