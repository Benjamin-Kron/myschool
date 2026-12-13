"use client";
import { useActionState } from "react";
import { revealHealth, type HealthRevealState } from "@/lib/data/health";

export function HealthReveal({ studentId }: { studentId: string }) {
  const [state, action, pending] = useActionState(revealHealth.bind(null, studentId), { status: "idle" } as HealthRevealState);

  if (state.status === "idle") {
    return (
      <form action={action} className="flex flex-wrap items-center gap-3">
        <button className="btn" type="submit" disabled={pending}>{pending ? "Ouverture…" : "Afficher la fiche santé"}</button>
        <span className="text-xs text-muted">Chaque consultation est enregistrée dans le journal d&apos;audit.</span>
      </form>
    );
  }
  if (state.status === "denied") return <p className="text-sm text-muted">Accès réservé à la direction et à l&apos;infirmerie.</p>;
  if (state.status === "empty") return <p className="text-sm text-muted">Aucune fiche santé enregistrée. (Consultation journalisée.)</p>;

  const d = state.details;
  return (
    <div className="flex flex-col gap-4">
      <dl className="kv">
        <dt>Médecin traitant</dt><dd>{d.doctor}</dd>
        <dt>Hôpital préféré</dt><dd>{d.hospital}</dd>
        <dt>Assurance</dt><dd>{d.insurance}</dd>
        <dt>Groupe sanguin</dt><dd>{d.bloodGroup ?? "Non renseigné"}</dd>
        <dt>Vaccins à jour</dt><dd>{d.vaccinesUpToDate ? "Oui" : <span className="badge badge-warn">À vérifier</span>}</dd>
      </dl>
      {d.allergies.length > 0 && (
        <div>
          <h3 className="eyebrow mb-1">Allergies</h3>
          <ul className="flex flex-col gap-1 text-sm">
            {d.allergies.map((a, i) => (
              <li key={i}><b>{a.substance}</b> · gravité {a.severity} — {a.action}</li>
            ))}
          </ul>
        </div>
      )}
      {d.treatments.length > 0 && (
        <div>
          <h3 className="eyebrow mb-1">Traitements</h3>
          <ul className="flex flex-col gap-1 text-sm">
            {d.treatments.map((t, i) => <li key={i}><b>{t.drug}</b> · {t.dosage} · {t.schedule}</li>)}
          </ul>
        </div>
      )}
      {state.plans.length > 0 && (
        <div>
          <h3 className="eyebrow mb-1">Dispositifs : pièces médicales</h3>
          <ul className="flex flex-col gap-1 text-sm">
            {state.plans.map((p, i) => <li key={i}><b>{p.kind}</b> · {p.details ? Object.values(p.details).join(" · ") : "—"}</li>)}
          </ul>
        </div>
      )}
      <p className="text-xs text-muted">Consultation enregistrée au journal d&apos;audit. {d.notes}</p>
    </div>
  );
}
