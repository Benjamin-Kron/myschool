"use client";
import { useActionState, useState } from "react";
import { saveRollCall, type SaveRollCallState } from "@/lib/attendance-actions";

type State = "present" | "absent" | "retard";
type Student = {
  id: string;
  name: string;
  hasAlert: boolean;
  plans: string[];
  state: State;
  minutesLate: number | null;
  reported: { origin: string; status: string; reason: string | null } | null;
};

const CHOICES: { v: State; label: string; short: string; on: string }[] = [
  { v: "present", label: "Présent", short: "P", on: "bg-ok text-white border-ok" },
  { v: "absent", label: "Absent", short: "A", on: "bg-danger text-white border-danger" },
  { v: "retard", label: "Retard", short: "R", on: "bg-warn text-white border-warn" },
];

export function RollCallSheet({ seanceId, day, validated, students, primary }: { seanceId: string; day: string; validated: boolean; students: Student[]; primary: boolean }) {
  const [marks, setMarks] = useState(() => Object.fromEntries(students.map((s) => [s.id, { state: s.state, minutesLate: s.minutesLate ?? 5 }])));
  const [state, action, pending] = useActionState(saveRollCall.bind(null, seanceId, day), { status: "idle" } as SaveRollCallState);

  const set = (id: string, patch: Partial<{ state: State; minutesLate: number }>) => setMarks((m) => ({ ...m, [id]: { ...m[id], ...patch } }));
  const allPresent = () => setMarks(Object.fromEntries(students.map((s) => [s.id, { state: s.reported ? "absent" : "present", minutesLate: 5 }])));
  const counts = Object.values(marks).reduce((c, m) => ({ ...c, [m.state]: c[m.state] + 1 }), { present: 0, absent: 0, retard: 0 } as Record<State, number>);
  const payload = JSON.stringify(students.map((s) => ({ studentId: s.id, state: marks[s.id].state, ...(marks[s.id].state === "retard" ? { minutesLate: marks[s.id].minutesLate } : {}) })));

  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="marks" value={payload} />
      <div className="card flex flex-wrap items-center gap-3 p-3">
        <span className="text-sm"><b className="text-ok">{counts.present}</b> présents · <b className="text-danger">{counts.absent}</b> absents · <b className="text-warn">{counts.retard}</b> retards</span>
        <button type="button" className="btn-ghost ml-auto" onClick={allPresent}>Tous présents</button>
      </div>
      {primary && <p className="text-xs text-muted">Premier degré : un appel par demi-journée.</p>}

      <ul className="card divide-y divide-line p-0">
        {students.map((s, i) => {
          const m = marks[s.id];
          return (
            <li key={s.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5">
              <span className="w-6 text-right text-xs text-muted">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <div className="font-semibold text-ink">{s.name}</div>
                <div className="flex flex-wrap gap-1">
                  {s.hasAlert && <span className="badge badge-ko">Alerte santé</span>}
                  {s.plans.map((p) => <span key={p} className="badge badge-warn">{p}</span>)}
                  {s.reported && (
                    <span className="badge badge-warn" title={s.reported.reason ?? undefined}>
                      {s.reported.origin === "parent" ? "Absence signalée par la famille" : "Absence saisie par la vie scolaire"}
                    </span>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-1.5" role="radiogroup" aria-label={`Présence de ${s.name}`}>
                {CHOICES.map((c) => (
                  <button
                    key={c.v}
                    type="button"
                    role="radio"
                    aria-checked={m.state === c.v}
                    title={c.label}
                    onClick={() => set(s.id, { state: c.v })}
                    className={`h-9 min-w-9 rounded-ctl border px-2.5 text-sm font-bold transition ${m.state === c.v ? c.on : "border-line bg-card text-muted hover:text-ink"}`}
                  >
                    <span className="sm:hidden">{c.short}</span>
                    <span className="hidden sm:inline">{c.label}</span>
                  </button>
                ))}
                {m.state === "retard" && (
                  <label className="flex items-center gap-1 text-xs text-muted">
                    <input
                      type="number"
                      min={1}
                      max={240}
                      value={m.minutesLate}
                      onChange={(e) => set(s.id, { minutesLate: Number(e.target.value) || 0 })}
                      className="input w-16 py-1"
                      aria-label={`Minutes de retard de ${s.name}`}
                    />
                    min
                  </label>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {state.status === "error" && <div className="alert alert-ko" role="alert"><b>!</b><span>{state.message}</span></div>}
      <div className="sticky bottom-0 -mx-5 flex items-center justify-end gap-3 border-t border-line bg-bg/90 px-5 py-3 backdrop-blur-md lg:-mx-8 lg:px-8">
        <span className="mr-auto text-sm text-muted">{counts.absent} absent{counts.absent > 1 ? "s" : ""} · {counts.retard} retard{counts.retard > 1 ? "s" : ""}</span>
        <button className="btn" type="submit" disabled={pending}>
          {pending ? "Enregistrement…" : validated ? "Modifier l'appel" : "Valider l'appel"}
        </button>
      </div>
    </form>
  );
}
