import Link from "next/link";
import type { RollCallState } from "@/lib/rules/absences";
import { lastSchoolDay, longDay, shiftSchoolDay, today } from "@/lib/calendar";

const STATE_CLASS: Record<RollCallState, string> = {
  fait: "badge-ok",
  non_fait: "badge-ko",
  en_cours: "badge-ac",
  a_venir: "badge-mu",
  prof_absent: "badge-warn",
};
const STATE_TEXT: Record<RollCallState, string> = {
  fait: "Fait",
  non_fait: "Non fait",
  en_cours: "En cours",
  a_venir: "À venir",
  prof_absent: "Prof. absent",
};

export function StateBadge({ state }: { state: RollCallState | null }) {
  if (!state) return <span className="badge badge-mu">Sans appel</span>;
  return <span className={`badge ${STATE_CLASS[state]}`}>{STATE_TEXT[state]}</span>;
}

const STATUS_CLASS: Record<string, string> = {
  non_justifiee: "badge-ko",
  justifiee: "badge-ok",
  en_attente_justificatif: "badge-warn",
  refusee: "badge-ko",
};
const STATUS_TEXT: Record<string, string> = {
  non_justifiee: "Non justifiée",
  justifiee: "Justifiée",
  en_attente_justificatif: "En attente",
  refusee: "Motif refusé",
};

export function StatusBadge({ status }: { status: string }) {
  return <span className={`badge ${STATUS_CLASS[status] ?? "badge-mu"}`}>{STATUS_TEXT[status] ?? status}</span>;
}

export function KindBadge({ kind, minutes }: { kind: "absence" | "retard"; minutes?: number | null }) {
  return kind === "absence"
    ? <span className="badge badge-ko">Absence</span>
    : <span className="badge badge-warn">Retard{minutes ? ` ${minutes} min` : ""}</span>;
}

/** Navigation jour précédent / aujourd'hui / jour suivant (jours ouvrés). */
export function DayNav({ day, base, extra = "" }: { day: string; base: string; extra?: string }) {
  const href = (d: string) => `${base}?date=${d}${extra}`;
  const t = today();
  const ref = lastSchoolDay(t);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Link className="btn-ghost" href={href(shiftSchoolDay(day, -1))} aria-label="Jour précédent">←</Link>
      <span className="min-w-40 text-center text-sm font-semibold text-ink first-letter:uppercase">{longDay(day)}</span>
      <Link className="btn-ghost" href={href(shiftSchoolDay(day, 1))} aria-label="Jour suivant">→</Link>
      {day !== ref && <Link className="btn-ghost" href={href(ref)}>{ref === t ? "Aujourd'hui" : "Dernier jour de classe"}</Link>}
    </div>
  );
}

/** Onglets de la vie scolaire. */
export function VsTabs({ current }: { current: "jour" | "suivi" }) {
  const tab = (on: boolean) => `rounded-ctl px-3 py-1.5 text-sm font-semibold no-underline ${on ? "bg-card text-accent shadow-card" : "text-muted hover:text-ink"}`;
  return (
    <nav className="mb-5 flex gap-1" aria-label="Vie scolaire">
      <Link className={tab(current === "jour")} href="/vie-scolaire" aria-current={current === "jour" ? "page" : undefined}>Appels du jour</Link>
      <Link className={tab(current === "suivi")} href="/vie-scolaire/absences" aria-current={current === "suivi" ? "page" : undefined}>Absences et retards</Link>
    </nav>
  );
}
