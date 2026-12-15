import { Section } from "@/components/ui";
import { getSchooling, LV2_LEVELS } from "@/lib/data/schooling";
import { addDays } from "@/lib/calendar";
import { changeClass, setGroups, setSpecialities } from "@/lib/schooling-actions";
import { fmtDate, GROUP_KIND } from "@/lib/format";

/** Scolarité de l'année : classe, spécialités, groupes, avec date d'effet. Administration · CPE. */
export async function SchoolingTab({ studentId }: { studentId: string }) {
  const sc = await getSchooling(studentId);
  const ref = sc.upcoming ?? sc.current;
  const levels = Array.from(new Set(sc.classes.map((c) => c.levelLabel)));
  const barrettes = Array.from(new Set(sc.specialites.map((g) => g.barrette!))).sort();
  const mySpecs = sc.memberships.filter((m) => m.kind === "specialite" && sc.activeIds.has(m.groupId));
  const effective = (
    <label className="flex items-center gap-2 text-sm text-muted">
      À partir du
      <input className="input w-auto py-1" type="date" name="effective" defaultValue={sc.today} min={sc.today} required />
    </label>
  );

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <div className="flex min-w-0 flex-col gap-4">
        <Section title="Classe">
          {sc.current ? (
            <p className="text-sm">
              <b className="text-ink">{sc.current.className}</b> <span className="text-muted">depuis le {fmtDate(sc.current.startsOn)}</span>
            </p>
          ) : (
            <p className="text-sm text-danger">Aucune inscription en cours.</p>
          )}
          {sc.upcoming && (
            <div className="alert alert-warn mt-3" role="status">
              <b>!</b>
              <span>Changement programmé : <b>{sc.upcoming.className}</b> à partir du {fmtDate(sc.upcoming.startsOn)}.</span>
            </div>
          )}
          {sc.history.length > 1 && (
            <ul className="mt-3 space-y-1 text-sm text-muted">
              {sc.history.map((e) => (
                <li key={e.id}>
                  {e.className} · du {fmtDate(e.startsOn)}{e.endsOn ? ` jusqu'au ${fmtDate(addDays(e.endsOn, -1))}` : ""}
                </li>
              ))}
            </ul>
          )}

          <form action={changeClass} className="mt-4 flex flex-col gap-3 border-t border-line pt-4">
            <input type="hidden" name="studentId" value={studentId} />
            <div className="flex flex-wrap items-center gap-2">
              <select name="classId" className="input w-auto" required defaultValue="" aria-label="Nouvelle classe">
                <option value="" disabled>Nouvelle classe…</option>
                {levels.map((l) => (
                  <optgroup key={l} label={l}>
                    {sc.classes.filter((c) => c.levelLabel === l).map((c) => (
                      <option key={c.id} value={c.id} disabled={c.id === ref?.classId}>
                        {c.name} ({c.size}{c.capacity ? `/${c.capacity}` : ""})
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
              {effective}
            </div>
            <input className="input" name="reason" placeholder="Motif (facultatif)" maxLength={200} />
            <div className="flex flex-wrap items-center gap-3">
              <button className="btn" type="submit">Changer de classe</button>
              <span className="text-xs text-muted">
                À cette date : appels, emploi du temps, professeur principal et notes de la nouvelle classe. Les absences et notes déjà saisies restent.
                Un changement de niveau arrête les spécialités de l&apos;ancien niveau.
              </span>
            </div>
          </form>
        </Section>

        <Section title="Historique des groupes">
          {sc.memberships.length === 0 ? (
            <p className="text-sm text-muted">Aucun groupe.</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {sc.memberships.map((m) => {
                const active = sc.activeIds.has(m.groupId) && (m.endsOn === null || m.endsOn > sc.today);
                return (
                  <li key={m.id} className={active ? "" : "text-muted"}>
                    <span className="badge badge-mu mr-2">{GROUP_KIND[m.kind]}</span>
                    {m.name} · du {fmtDate(m.startsOn)}{m.endsOn ? ` jusqu'au ${fmtDate(addDays(m.endsOn, -1))}` : ""}
                    {m.startsOn > sc.today && <span className="badge badge-warn ml-2">Programmé</span>}
                  </li>
                );
              })}
            </ul>
          )}
        </Section>
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        {sc.specialites.length > 0 && (
          <Section title="Spécialités" aside={<span className="text-xs text-muted">Une par barrette</span>}>
            {mySpecs.length < barrettes.length && (
              <div className="alert alert-warn mb-3" role="status"><b>!</b><span>Spécialités à choisir ({mySpecs.length}/{barrettes.length}).</span></div>
            )}
            <form action={setSpecialities} className="flex flex-col gap-4">
              <input type="hidden" name="studentId" value={studentId} />
              {barrettes.map((b) => (
                <fieldset key={b}>
                  <legend className="mb-1.5 text-sm font-semibold text-ink">
                    Barrette {b} <span className="font-normal text-muted">· {sc.barretteSlots.get(b)}</span>
                  </legend>
                  <div className="flex flex-col gap-1">
                    {sc.specialites.filter((g) => g.barrette === b).map((g) => {
                      const mine = sc.activeIds.has(g.id);
                      const full = !mine && !!g.maxSize && g.size >= g.maxSize;
                      return (
                        <label key={g.id} className={`flex items-center gap-2 rounded-ctl border px-3 py-2 text-sm ${mine ? "border-accent bg-accent-soft" : "border-line"} ${full ? "opacity-50" : ""}`}>
                          <input type="radio" name={`barrette_${b}`} value={g.id} defaultChecked={mine} disabled={full} required />
                          <b className="text-ink">{g.subject}</b>
                          <span className="text-muted">{g.teacher}</span>
                          <span className="ml-auto text-xs text-muted">{g.size}{g.maxSize ? `/${g.maxSize}` : ""} élèves</span>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              ))}
              <div className="flex flex-wrap items-center gap-3">
                {effective}
                <button className="btn" type="submit">Enregistrer les spécialités</button>
              </div>
              <p className="text-xs text-muted">L&apos;élève rejoint les cours et les appels de la nouvelle spécialité à cette date ; ses notes de l&apos;ancienne restent sur le bulletin de la période.</p>
            </form>
          </Section>
        )}

        <Section title="Groupes">
          <form action={setGroups} className="flex flex-col gap-4">
            <input type="hidden" name="studentId" value={studentId} />
            {ref && LV2_LEVELS.includes(ref.levelCode) && (
              <fieldset>
                <legend className="mb-1.5 text-sm font-semibold text-ink">LV2</legend>
                <div className="flex flex-wrap gap-2">
                  {sc.lv2.map((g) => (
                    <label key={g.id} className="flex items-center gap-2 rounded-ctl border border-line px-3 py-2 text-sm">
                      <input type="radio" name="lv2" value={g.id} defaultChecked={sc.activeIds.has(g.id)} /> {g.name.replace(/^LV2 /, "")}
                    </label>
                  ))}
                  <label className="flex items-center gap-2 rounded-ctl border border-line px-3 py-2 text-sm text-muted">
                    <input type="radio" name="lv2" value="" defaultChecked={!sc.lv2.some((g) => sc.activeIds.has(g.id))} /> Aucune
                  </label>
                </div>
              </fieldset>
            )}
            <fieldset>
              <legend className="mb-1.5 text-sm font-semibold text-ink">Clubs et garderie</legend>
              <div className="flex flex-wrap gap-2">
                {sc.activities.map((g) => {
                  const mine = sc.activeIds.has(g.id);
                  const full = !mine && !!g.maxSize && g.size >= g.maxSize;
                  return (
                    <label key={g.id} className={`flex items-center gap-2 rounded-ctl border border-line px-3 py-2 text-sm ${full ? "opacity-50" : ""}`}>
                      <input type="checkbox" name="activite" value={g.id} defaultChecked={mine} disabled={full} /> {g.name}
                      <span className="text-xs text-muted">{g.size}{g.maxSize ? `/${g.maxSize}` : ""}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
            <div className="flex flex-wrap items-center gap-3">
              {effective}
              <button className="btn" type="submit">Enregistrer les groupes</button>
            </div>
          </form>
        </Section>
      </div>
    </div>
  );
}
