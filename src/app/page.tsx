import Link from "next/link";
import { Logo } from "@/components/brand";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center gap-8 px-6 py-16">
      <div className="flex items-center gap-3">
        <Logo size={44} />
        <div>
          <h1 className="text-3xl font-bold tracking-tight">MySchool</h1>
          <p className="text-muted">Vie scolaire, dossiers élèves et familles · établissement du réseau AEFE</p>
        </div>
      </div>
      <p className="max-w-xl text-base text-ink">
        Première version de l&apos;application : dossier élève (identité, scolarité, responsables et droits, consentements,
        santé à accès restreint), classes et journal d&apos;audit. Les absences et l&apos;appel arrivent au prochain jalon.
      </p>
      <div className="flex flex-wrap gap-3">
        <Link href="/connexion" className="btn no-underline">Ouvrir la démonstration</Link>
        <a href="/prototype/index.html" className="btn-ghost no-underline">Voir le prototype d&apos;origine</a>
      </div>
      <p className="text-xs text-muted">Toutes les personnes et données affichées sont fictives.</p>
    </main>
  );
}
