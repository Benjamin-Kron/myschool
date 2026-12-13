import { decideAbsences } from "@/lib/attendance-actions";

const REASONS = ["Maladie", "Rendez-vous médical", "Raison familiale", "Transport", "Convocation officielle", "Autre"];

/** Justifier, refuser ou rouvrir les absences (ou retards) d'un élève sur une journée. */
export function DecisionForm({ studentId, day, kind, status, back }: { studentId: string; day: string; kind: "absence" | "retard"; status: string; back: string }) {
  const hidden = (
    <>
      <input type="hidden" name="studentId" value={studentId} />
      <input type="hidden" name="day" value={day} />
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="back" value={back} />
    </>
  );
  if (status === "justifiee" || status === "refusee") {
    return (
      <form action={decideAbsences} className="flex justify-end">
        {hidden}
        <button className="btn-ghost px-2 py-1 text-xs" name="status" value="non_justifiee" type="submit">Rouvrir</button>
      </form>
    );
  }
  return (
    <form action={decideAbsences} className="flex items-center justify-end gap-1.5 whitespace-nowrap">
      {hidden}
      <select name="reason" className="input w-32 py-1 text-xs" aria-label="Motif" defaultValue="">
        <option value="">Motif…</option>
        {REASONS.map((r) => <option key={r}>{r}</option>)}
      </select>
      <button className="btn px-2.5 py-1 text-xs" name="status" value="justifiee" type="submit">Justifier</button>
      <button className="btn-ghost px-2.5 py-1 text-xs" name="status" value="refusee" type="submit">Refuser</button>
    </form>
  );
}
