import Link from "next/link";
import type { ReactNode } from "react";

export function PageHeader({ eyebrow, title, children, back }: { eyebrow?: string; title: ReactNode; children?: ReactNode; back?: { href: string; label: string } }) {
  return (
    <div className="mb-6 flex flex-wrap items-end gap-3">
      <div className="min-w-0">
        {back && (
          <Link href={back.href} className="mb-1 inline-block text-sm">← {back.label}</Link>
        )}
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h1 className="h1">{title}</h1>
      </div>
      {children && <div className="ml-auto flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

export function Kpi({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: string; tone?: "ok" | "warn" | "ko" | "ac" }) {
  const color = tone === "warn" ? "text-warn" : tone === "ko" ? "text-danger" : tone === "ok" ? "text-ok" : tone === "ac" ? "text-accent" : "text-ink";
  return (
    <div className="card flex flex-col justify-between gap-2 p-4">
      <div className="text-xs font-semibold text-muted">{label}</div>
      <div className={`text-3xl font-bold tracking-tight ${color}`}>{value}</div>
      {hint && <div className="text-xs text-muted">{hint}</div>}
    </div>
  );
}

export function TrackBadge({ code }: { code: string | null | undefined }) {
  if (!code) return null;
  return <span className={`badge ${code === "BI" ? "badge-bi" : "badge-bf"}`}>{code}</span>;
}

export function Section({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="card">
      <div className="mb-3 flex items-center gap-2">
        <h2 className="h2">{title}</h2>
        {aside && <div className="ml-auto">{aside}</div>}
      </div>
      {children}
    </section>
  );
}

export function TableSkeleton({ rows = 8 }: { rows?: number }) {
  return (
    <div className="card flex flex-col gap-2">
      {Array.from({ length: rows }, (_, i) => <div key={i} className="skeleton h-8" />)}
    </div>
  );
}
