import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader, Section, TableSkeleton, TrackBadge } from "@/components/ui";
import { getViewer, requireRole } from "@/lib/dal";
import { getClass } from "@/lib/data/classes";
import { listStudents } from "@/lib/data/students";
import { age } from "@/lib/format";

export const metadata: Metadata = { title: "Classe" };

export default function Page(props: PageProps<"/classes/[id]">) {
  return (
    <Suspense fallback={<><div className="skeleton mb-6 h-10 w-60" /><TableSkeleton /></>}>
      <ClassView params={props.params} />
    </Suspense>
  );
}

async function ClassView({ params }: { params: PageProps<"/classes/[id]">["params"] }) {
  const { id } = await params;
  const v = await getViewer();
  requireRole(v, ["direction", "vie_scolaire", "infirmerie", "comptabilite", "professeur"]);
  const [{ cls, teachings }, { rows }] = await Promise.all([getClass(v, id), listStudents(v, { classId: id })]);
  const hours = teachings.reduce((n, t) => n + t.hours, 0);
  return (
    <>
      <PageHeader back={{ href: "/classes", label: "Classes" }} eyebrow={`${cls.level} · salle ${cls.room}`} title={cls.name}>
        <span className="badge badge-mu">{cls.size} élèves</span>
        {cls.mainTeacher && <span className="badge badge-ac">PP : {cls.mainTeacher}</span>}
      </PageHeader>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.4fr_1fr]">
        <Section title="Élèves">
          <table className="tbl">
            <thead><tr><th>Élève</th><th>Parcours</th><th>Âge</th><th>Suivi</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td><Link href={`/eleves/${r.id}`} className="font-semibold">{r.lastName} {r.firstNames}</Link></td>
                  <td><TrackBadge code={r.track} /></td>
                  <td className="tabular-nums">{age(r.birthDate)} ans</td>
                  <td><div className="flex flex-wrap gap-1">
                    {r.hasAlert && <span className="badge badge-ko">Santé</span>}
                    {r.plans.map((p) => <span key={p} className="badge badge-warn">{p}</span>)}
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
        <Section title="Enseignements" aside={<span className="text-xs text-muted">{hours} h / semaine</span>}>
          <table className="tbl">
            <thead><tr><th>Matière</th><th>Enseignant</th><th>H</th><th>Coef.</th></tr></thead>
            <tbody>
              {teachings.map((t) => (
                <tr key={t.subject + t.staffId}>
                  <td>{t.subject}</td>
                  <td>{t.first} {t.last}</td>
                  <td className="tabular-nums">{t.hours}</td>
                  <td className="tabular-nums">{t.coefficient}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
      </div>
    </>
  );
}
