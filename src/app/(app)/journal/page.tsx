import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader, TableSkeleton } from "@/components/ui";
import { getViewer, requireRole } from "@/lib/dal";
import { listAudit } from "@/lib/data/classes";
import { fmtDateTime } from "@/lib/format";
import { ROLE_LABEL } from "@/lib/rules/access";

export const metadata: Metadata = { title: "Journal d'audit" };

const ACTION: Record<string, string> = { "health.read": "Lecture fiche santé", "auth.login": "Connexion" };

export default function Page() {
  return (
    <Suspense fallback={<TableSkeleton />}>
      <Journal />
    </Suspense>
  );
}

async function Journal() {
  const v = await getViewer();
  requireRole(v, ["direction"]);
  const rows = await listAudit(v);
  return (
    <>
      <PageHeader eyebrow="RGPD" title="Journal d'audit">
        <span className="badge badge-mu">Insertion seule · non modifiable</span>
      </PageHeader>
      <div className="card overflow-x-auto p-0">
        <table className="tbl">
          <thead><tr><th>Date</th><th>Utilisateur</th><th>Rôle</th><th>Action</th><th>Élève</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="tabular-nums text-muted">{fmtDateTime(r.at)}</td>
                <td>{r.user ?? "—"}</td>
                <td>{r.role ? ROLE_LABEL[r.role] : "—"}</td>
                <td>{r.action === "health.read" ? <span className="badge badge-ko">{ACTION[r.action]}</span> : ACTION[r.action] ?? r.action}</td>
                <td>{r.student && r.entityId ? <Link href={`/eleves/${r.entityId}`}>{r.student}</Link> : "—"}</td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={5} className="py-10 text-center text-muted">Aucun événement.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
