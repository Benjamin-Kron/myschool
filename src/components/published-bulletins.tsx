import { Section } from "@/components/ui";
import { BULLETIN_STATE, BulletinView } from "@/components/bulletin";
import { publishedBulletins, type BulletinData } from "@/lib/data/grades";
import { fmtDate } from "@/lib/format";

/** Bulletins publiés (famille, élève) : la dernière version publiée de chaque période. */
export async function PublishedBulletins({ studentId }: { studentId: string }) {
  const list = await publishedBulletins(studentId);
  const latest = list.filter((x, i) => list.findIndex((y) => y.period.id === x.period.id) === i);
  return (
    <Section title="Bulletins">
      {latest.length === 0 ? (
        <p className="text-sm text-muted">Aucun bulletin publié pour l&apos;instant.</p>
      ) : (
        <div className="flex flex-col gap-2">
          {latest.map(({ card, period }) => (
            <details key={card.id} className="group">
              <summary className="flex cursor-pointer items-center gap-2 text-sm">
                <b className="text-ink">{period.label}</b>
                <span className={`badge ${BULLETIN_STATE.publie.tone}`}>Publié{card.version > 1 ? ` · v${card.version}` : ""}</span>
                <span className="text-muted">le {fmtDate(card.publishedAt!.toISOString().slice(0, 10))}</span>
              </summary>
              <div className="mt-2"><BulletinView data={card.snapshot as BulletinData} /></div>
            </details>
          ))}
        </div>
      )}
    </Section>
  );
}
