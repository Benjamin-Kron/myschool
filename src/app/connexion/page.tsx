import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Logo } from "@/components/brand";
import { isDemo } from "@/db/client";
import { demoLogin } from "@/lib/auth-actions";
import { listPersonas } from "@/lib/data/classes";
import { ROLE_LABEL } from "@/lib/rules/access";

export const metadata: Metadata = { title: "Connexion" };

const ROLE_HINT: Record<string, string> = {
  direction: "Tout l'établissement, santé détaillée, journal d'audit",
  vie_scolaire: "Tous les élèves, alertes santé sans le détail",
  infirmerie: "Santé détaillée (lecture journalisée)",
  professeur: "Ses classes uniquement, aménagements pédagogiques",
  parent: "Ses enfants et ses propres droits",
  comptabilite: "Identité et responsables payeurs",
};

export default function LoginPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-4xl flex-col justify-center gap-6 px-6 py-12">
      <div className="flex items-center gap-3">
        <Logo size={40} />
        <div>
          <h1 className="h1">Connexion</h1>
          <p className="text-muted">Choisissez un profil fictif pour explorer l&apos;application selon ses droits.</p>
        </div>
      </div>
      <Suspense fallback={<div className="grid gap-3 sm:grid-cols-2">{Array.from({ length: 6 }, (_, i) => <div key={i} className="skeleton h-24" />)}</div>}>
        <Personas />
      </Suspense>
      <p className="text-xs text-muted">
        En production, la connexion se fera avec les comptes Google Workspace de l&apos;établissement ; cet écran n&apos;existe qu&apos;en démonstration.
      </p>
    </main>
  );
}

async function Personas() {
  await connection();
  if (!isDemo()) {
    return <div className="alert alert-info">La connexion par compte d&apos;établissement sera activée avec la mise en production.</div>;
  }
  const personas = await listPersonas();
  const order = ["direction", "vie_scolaire", "infirmerie", "professeur", "parent", "comptabilite"];
  personas.sort((a, b) => order.indexOf(a.role) - order.indexOf(b.role));
  return (
    <section aria-label={personas[0]?.school}>
      <h2 className="eyebrow mb-3">{personas[0]?.school} · {personas[0]?.city}</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {personas.map((p) => (
          <form key={p.id} action={demoLogin}>
            <input type="hidden" name="membershipId" value={p.id} />
            <button type="submit" className="card flex h-full w-full flex-col items-start gap-1 p-4 text-left transition hover:-translate-y-0.5 hover:border-accent hover:shadow-lift">
              <span className="badge badge-ac">{ROLE_LABEL[p.role]}</span>
              <span className="mt-1 font-semibold text-ink">{p.name}</span>
              <span className="text-xs text-muted">{p.label}</span>
              <span className="mt-1 text-xs text-muted">{ROLE_HINT[p.role]}</span>
            </button>
          </form>
        ))}
      </div>
    </section>
  );
}
