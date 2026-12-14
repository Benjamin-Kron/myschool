import { Suspense } from "react";
import Link from "next/link";
import { Logo } from "@/components/brand";
import { Nav, type NavItem } from "@/components/nav";
import { ThemeToggle } from "@/components/theme-toggle";
import { getViewer } from "@/lib/dal";
import { logout } from "@/lib/auth-actions";
import { ROLE_LABEL } from "@/lib/rules/access";
import type { Role } from "@/db/schema";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="mx-auto grid min-h-screen max-w-[1440px] grid-cols-1 lg:grid-cols-[248px_1fr]">
      <aside className="z-10 lg:sticky lg:top-0 flex flex-col gap-4 border-b border-line bg-bg2/80 px-4 py-3 backdrop-blur-md lg:h-screen lg:border-r lg:border-b-0 lg:py-5">
        <Link href="/accueil" className="flex items-center gap-2.5 no-underline" aria-label="MySchool, accueil">
          <Logo />
          <span>
            <b className="block text-lg leading-none font-bold tracking-tight text-ink">MySchool</b>
            <small className="text-[11px] font-medium text-muted">Vie scolaire</small>
          </span>
        </Link>
        <Suspense fallback={<div className="skeleton h-40" />}>
          <SideNav />
        </Suspense>
        <div className="mt-auto hidden lg:block">
          <Suspense fallback={null}>
            <UserCard />
          </Suspense>
        </div>
      </aside>
      <div className="min-w-0">
        <header className="flex flex-wrap items-center gap-2 border-b border-line px-5 py-3 lg:px-8">
          <Suspense fallback={<span className="skeleton h-6 w-64" />}>
            <SchoolHeader />
          </Suspense>
          <div className="ml-auto flex items-center gap-2">
            <ThemeToggle />
            <form action={logout} className="lg:hidden">
              <button className="btn-ghost" type="submit">Profil</button>
            </form>
          </div>
        </header>
        <main className="px-5 py-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}

const NAV: Record<Role, NavItem[]> = {
  admin: [
    { href: "/accueil", label: "Aujourd'hui", icon: "home" },
    { href: "/absences", label: "Absences", icon: "check" },
    { href: "/eleves", label: "Élèves", icon: "users" },
    { href: "/classes", label: "Classes", icon: "grid" },
  ],
  professeur: [
    { href: "/accueil", label: "Aujourd'hui", icon: "home" },
    { href: "/emploi-du-temps", label: "Emploi du temps", icon: "cal" },
    { href: "/classes", label: "Mes classes", icon: "grid" },
  ],
  eleve: [
    { href: "/accueil", label: "Aujourd'hui", icon: "home" },
    { href: "/emploi-du-temps", label: "Emploi du temps", icon: "cal" },
    { href: "/absences", label: "Mes absences", icon: "check" },
  ],
  parent: [{ href: "/accueil", label: "Mes enfants", icon: "users" }],
  comptabilite: [
    { href: "/accueil", label: "Familles", icon: "home" },
    { href: "/eleves", label: "Élèves", icon: "users" },
  ],
};

async function SideNav() {
  const v = await getViewer();
  return <Nav items={NAV[v.role]} />;
}

async function SchoolHeader() {
  const v = await getViewer();
  return (
    <div className="flex min-w-0 items-center gap-2">
      <span className="truncate text-sm font-semibold text-ink">{v.schoolName}</span>
      <span className="text-sm text-muted">· {v.schoolCity}</span>
      {v.demo && <span className="badge badge-warn" title="Données fictives ; les modifications ne sont pas conservées au redémarrage">Démo</span>}
    </div>
  );
}

async function UserCard() {
  const v = await getViewer();
  return (
    <div className="card flex flex-col gap-2 p-3">
      <div>
        <div className="text-sm font-semibold text-ink">{v.displayName}</div>
        <div className="text-xs text-muted">{ROLE_LABEL[v.role]}</div>
      </div>
      <form action={logout}>
        <button className="btn-ghost w-full" type="submit">Changer de profil</button>
      </form>
    </div>
  );
}
