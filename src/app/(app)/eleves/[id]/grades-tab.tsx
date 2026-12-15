import Link from "next/link";
import { type Period, RESULT_STATUS_LABEL, studentGrades } from "@/lib/data/grades";
import { saveResult } from "@/lib/grades-actions";
import { fmtDate } from "@/lib/format";
import { avg } from "@/components/bulletin";

/** Notes de la période, par matière, modifiables une à une. Administration · CPE. */
export async function GradesTab({ studentId, periods, period }: { studentId: string; periods: Period[]; period: Period }) {
  const { subjects, general } = await studentGrades(studentId, period);
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {periods.map((p) => (
          <Link key={p.id} href={`/eleves/${studentId}?onglet=notes&periode=${p.code}`} className={`badge no-underline ${p.id === period.id ? "badge-ac" : "badge-mu"}`}>
            {p.label}
          </Link>
        ))}
        <span className="ml-auto text-sm text-muted">
          Moyenne générale <b className="text-lg text-ink">{avg(general)}</b>
        </span>
      </div>

      {subjects.length === 0 && <p className="card p-4 text-sm text-muted">Aucune évaluation sur cette période.</p>}

      <div className="flex flex-col gap-4">
        {subjects.map((x) => (
          <section key={x.subject} className="card p-0">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-line px-4 py-3">
              <h2 className="h2">{x.subject}</h2>
              <span className="text-sm text-muted">{x.teacher} · coef. {x.coefficient}</span>
              <span className="ml-auto text-sm text-muted">
                Moyenne <b className="text-ink">{avg(x.average)}</b> · classe {avg(x.classAverage)}
                {x.min !== null && <> ({avg(x.min)} – {avg(x.max)})</>}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="tbl">
                <tbody>
                  {x.evaluations.map((e) => (
                    <tr key={e.evaluationId} id={`ev-${e.evaluationId}`}>
                      <td className="w-20 whitespace-nowrap text-muted">{fmtDate(e.day).slice(0, 5)}</td>
                      <td>
                        <span className="text-ink">{e.title}</span>
                        <div className="text-xs text-muted">{e.kind} · /{e.outOf} · coef. {e.coefficient}</div>
                      </td>
                      <td className="text-right">
                        <form action={saveResult} className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                          <input type="hidden" name="studentId" value={studentId} />
                          <input type="hidden" name="evaluationId" value={e.evaluationId} />
                          <input type="hidden" name="period" value={period.code} />
                          <input
                            name="value"
                            inputMode="decimal"
                            className="input w-16 py-1 text-right"
                            defaultValue={e.value !== null ? String(e.value).replace(".", ",") : ""}
                            aria-label={`Note sur ${e.outOf}`}
                            placeholder="—"
                          />
                          <span className="text-xs text-muted">/{e.outOf}</span>
                          <select name="status" className="input w-28 py-1 text-xs" defaultValue={e.status ?? "note"} aria-label="Statut">
                            {Object.entries(RESULT_STATUS_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                          </select>
                          <button className="btn-ghost px-2.5 py-1 text-xs" type="submit">{e.resultId ? "Modifier" : "Saisir"}</button>
                        </form>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
