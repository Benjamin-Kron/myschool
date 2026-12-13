import { Suspense } from "react";
import Link from "next/link";
import { Logo } from "@/components/brand";
import { Nav, type NavItem } from "@/components/nav";
import { ThemeToggle } from "@/components/theme-toggle";
import { getViewer } from "@/lib/dal";
import { logout } from "@/lib/auth-actions";
import { ROLE_LABEL, seesWholeSchool } from "@/lib/rules/access";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="mx-auto grid min-h-screen max-w-[1440px] grid-cols-1 lg:grid-cols-[248px_1fr]">
      <aside className="sticky top-0 z-10 flex flex-col gap-4 border-b border-line bg-bg2/80 px-4 py-3 backdrop-blur-md lg:h-screen lg:border-r lg:border-b-0 lg:py-5">
        <Link href="/accueil" className="flex items-center gap-2.5 no-underline" aria-label="MySchool, accueil">
          <Logo />
          <span>
            <b className="block text-lg leading-none font-bold tracking-tight text-ink">MySchool</b>
            <small className="text-[11px] font-medium text-muted">Vie scolaire · AEFE</small>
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
            <span className="badge badge-mu">2026-2027</span>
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

async function SideNav() {
  const v = await getViewer();
  const items: NavItem[] = [{ href: "/accueil", label: "Accueil", icon: "home" }];
  items.push({ href: "/eleves", label: v.role === "parent" ? "Mes enfants" : "Élèves", icon: "users" });
  if (seesWholeSchool(v.role) || v.role === "professeur") items.push({ href: "/classes", label: v.role === "professeur" ? "Mes classes" : "Classes", icon: "grid" });
  if (["professeur", "direction", "vie_scolaire"].includes(v.role)) items.push({ href: "/emploi-du-temps", label: "Emploi du temps", icon: "cal" });
  if (["direction", "vie_scolaire"].includes(v.role)) items.push({ href: "/vie-scolaire", label: "Vie scolaire", icon: "check" });
  if (v.role === "direction") items.push({ href: "/journal", label: "Journal d'audit", icon: "log" });
  return <Nav items={items} />;
}

async function SchoolHeader() {
  const v = await getViewer();
  return (
    <div className="flex min-w-0 items-center gap-2">
      <span className="truncate text-sm font-semibold text-ink">{v.schoolName}</span>
      <span className="text-sm text-muted">· {v.schoolCity}</span>
      {v.demo && <span className="badge badge-warn" title="Données entièrement fictives">Démo · données fictives</span>}
      {v.ephemeral && <span className="badge badge-mu" title="Base en mémoire : les modifications ne sont pas conservées">Base éphémère</span>}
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
