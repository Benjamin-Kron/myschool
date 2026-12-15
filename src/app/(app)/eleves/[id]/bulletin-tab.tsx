import Link from "next/link";
import { avg, BULLETIN_STATE, BulletinView } from "@/components/bulletin";
import { COUNCIL_OPINIONS, type Period, studentBulletin } from "@/lib/data/grades";
import { saveBulletin } from "@/lib/grades-actions";
import { fmtDateTime } from "@/lib/format";

/** Bulletin d'une période : saisie (provisoire), validation, publication, correction par nouvelle version. */
export async function BulletinTab({ studentId, periods, period }: { studentId: string; periods: Period[]; period: Period }) {
  const { versions, current, data, changed } = await studentBulletin(studentId, period);
  const state = current?.state ?? "provisoire";
  const hidden = (
    <>
      <input type="hidden" name="studentId" value={studentId} />
      <input type="hidden" name="period" value={period.code} />
    </>
  );

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {periods.map((p) => (
          <Link key={p.id} href={`/eleves/${studentId}?onglet=bulletins&periode=${p.code}`} className={`badge no-underline ${p.id === period.id ? "badge-ac" : "badge-mu"}`}>
            {p.label}
          </Link>
        ))}
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 className="h2">Bulletin · {period.label}</h2>
        <span className={`badge ${BULLETIN_STATE[state].tone}`}>{BULLETIN_STATE[state].label}</span>
        {current && current.version > 1 && <span className="badge badge-mu">Version {current.version}</span>}
        <span className="text-sm text-muted">{data.className ?? ""}</span>
        <span className="ml-auto text-sm text-muted">
          {current?.publishedAt ? `Publié le ${fmtDateTime(current.publishedAt)}` : current?.validatedAt ? `Validé le ${fmtDateTime(current.validatedAt)}` : "Calculé à partir des notes actuelles"}
        </span>
      </div>

      {changed.length > 0 && (
        <div className="alert alert-warn mb-3" role="status">
          <b>!</b>
          <span>
            Des notes ont changé depuis la {state === "publie" ? "publication" : "validation"} ({changed.join(", ")}). Ce bulletin reste figé :{" "}
            {state === "publie" ? "corrigez-le pour publier une nouvelle version." : "rouvrez-le pour le mettre à jour."}
          </span>
        </div>
      )}

      {state === "provisoire" ? (
        <form action={saveBulletin}>
          {hidden}
          <BulletinView
            data={data}
            appreciation={(i) => (
              <>
                <input type="hidden" name={`subj_${i}`} value={data.lines[i].subject} />
                <textarea name={`appr_${i}`} defaultValue={data.lines[i].appreciation} rows={2} maxLength={600} className="input min-h-14 py-1.5 text-sm" aria-label={`Appréciation ${data.lines[i].subject}`} />
              </>
            )}
            footer={
              <div className="flex flex-col gap-3 border-t border-line px-4 py-4">
                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex items-center gap-2 text-sm font-semibold text-ink">
                    Avis du conseil
                    <select name="councilOpinion" className="input w-auto py-1" defaultValue={data.councilOpinion ?? ""}>
                      <option value="">Aucun</option>
                      {COUNCIL_OPINIONS.map((o) => <option key={o}>{o}</option>)}
                    </select>
                  </label>
                  <span className="text-sm text-muted">Moyenne générale {avg(data.general)}</span>
                </div>
                <textarea name="comment" defaultValue={data.comment ?? ""} rows={2} maxLength={1000} className="input text-sm" placeholder="Appréciation générale (professeur principal, conseil de classe)" />
                <div className="flex flex-wrap items-center gap-2">
                  <button className="btn-ghost" type="submit" name="intent" value="enregistrer">Enregistrer</button>
                  <button className="btn" type="submit" name="intent" value="valider">Valider le bulletin</button>
                  <span className="text-xs text-muted">Valider fige les moyennes, appréciations et absences. Rien n&apos;est visible par la famille avant la publication.</span>
                </div>
              </div>
            }
          />
        </form>
      ) : (
        <>
          <BulletinView data={data} />
          <form action={saveBulletin} className="mt-3 flex flex-wrap items-center gap-2">
            {hidden}
            {state === "valide" && (
              <>
                <button className="btn" type="submit" name="intent" value="publier">Publier aux familles</button>
                <button className="btn-ghost" type="submit" name="intent" value="rouvrir">Rouvrir</button>
                <span className="text-xs text-muted">Publié, le bulletin est visible par l&apos;élève et les responsables qui ont accès aux bulletins ; il ne pourra plus être modifié.</span>
              </>
            )}
            {state === "publie" && (
              <>
                <button className="btn-ghost" type="submit" name="intent" value="corriger">Corriger (nouvelle version)</button>
                <span className="text-xs text-muted">La version publiée reste consultable ; la nouvelle repart en provisoire.</span>
              </>
            )}
          </form>
        </>
      )}

      {versions.length > 1 && (
        <div className="mt-4 text-sm text-muted">
          Versions :{" "}
          {versions.map((x, i) => (
            <span key={x.id}>
              {i > 0 && " · "}v{x.version} {BULLETIN_STATE[x.state].label.toLowerCase()}
              {x.publishedAt ? ` le ${fmtDateTime(x.publishedAt)}` : ""}
            </span>
          ))}
        </div>
      )}
    </>
  );
}
