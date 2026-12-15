import type { ReactNode } from "react";
import type { BulletinData } from "@/lib/data/grades";

/** Moyenne sur 20, format français (13,42) ; tiret si rien à moyenner. */
export const avg = (x: number | null | undefined) => (x === null || x === undefined ? "—" : x.toFixed(2).replace(".", ","));

export const BULLETIN_STATE: Record<string, { label: string; tone: string }> = {
  provisoire: { label: "Provisoire", tone: "badge-warn" },
  valide: { label: "Validé", tone: "badge-ac" },
  publie: { label: "Publié", tone: "badge-ok" },
};

/**
 * Bulletin en lecture : moyennes par matière, appréciations, absences, avis du conseil.
 * `appreciation` permet de remplacer la cellule d'appréciation (saisie quand le bulletin est provisoire).
 */
export function BulletinView({ data, appreciation, footer }: { data: BulletinData; appreciation?: (i: number) => ReactNode; footer?: ReactNode }) {
  // En lecture seule sur mobile, l'appréciation passe sous la matière plutôt que dans une colonne coupée.
  const apprCol = appreciation ? "" : "hidden sm:table-cell ";
  const { halfDays, unjustified, retards } = data.absences;
  const absences = (
    <>
      Absences : {halfDays} demi-journée{halfDays > 1 ? "s" : ""}
      {unjustified > 0 && `, dont ${unjustified} non justifiée${unjustified > 1 ? "s" : ""}`}
      {" · "}{retards} retard{retards > 1 ? "s" : ""}
    </>
  );
  return (
    <div className="card p-0">
      <div className="overflow-x-auto">
        <table className="tbl">
          <thead>
            <tr>
              <th>Matière</th>
              <th className="text-right">Élève</th>
              <th className="hidden text-right sm:table-cell">Classe</th>
              <th className="hidden text-right md:table-cell">Min – max</th>
              <th className={`${apprCol}w-[45%]`}>Appréciation</th>
            </tr>
          </thead>
          <tbody>
            {data.lines.map((l, i) => (
              <tr key={l.subject}>
                <td>
                  <b className="text-ink">{l.subject}</b>
                  <div className="text-xs text-muted">{l.teacher} · coef. {l.coefficient}</div>
                  {!appreciation && l.appreciation && <p className="mt-1 text-sm sm:hidden">{l.appreciation}</p>}
                </td>
                <td className="text-right font-semibold text-ink">{avg(l.average)}</td>
                <td className="hidden text-right text-muted sm:table-cell">{avg(l.classAverage)}</td>
                <td className="hidden text-right whitespace-nowrap text-muted md:table-cell">{l.min !== null ? `${avg(l.min)} – ${avg(l.max)}` : "—"}</td>
                <td className={`${apprCol}text-sm`}>{appreciation ? appreciation(i) : l.appreciation || <span className="text-muted">—</span>}</td>
              </tr>
            ))}
            <tr>
              <td>
                <b className="text-ink">Moyenne générale</b>
                {!appreciation && <p className="mt-1 text-sm text-muted sm:hidden">{absences}</p>}
              </td>
              <td className="text-right text-lg font-bold text-ink">{avg(data.general)}</td>
              <td className="hidden sm:table-cell" />
              <td className="hidden md:table-cell" />
              <td className={`${apprCol}text-sm text-muted`}>{absences}</td>
            </tr>
          </tbody>
        </table>
      </div>
      {footer ?? (
        (data.councilOpinion || data.comment) && (
          <div className="border-t border-line px-4 py-3 text-sm">
            {data.councilOpinion && <p><b className="text-ink">Avis du conseil de classe :</b> {data.councilOpinion}</p>}
            {data.comment && <p className="mt-1 text-muted">{data.comment}</p>}
          </div>
        )
      )}
    </div>
  );
}
