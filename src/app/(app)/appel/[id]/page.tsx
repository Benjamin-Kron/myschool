import { Suspense } from "react";
import type { Metadata } from "next";
import { PageHeader, TableSkeleton } from "@/components/ui";
import { StateBadge } from "@/components/attendance";
import { getViewer } from "@/lib/dal";
import { getRollCallSheet, manageAttendance } from "@/lib/data/attendance";
import { fmtDateTime } from "@/lib/format";
import { hourLabel, isIsoDay, lastSchoolDay, longDay, today } from "@/lib/calendar";
import { RollCallSheet } from "./sheet";

export const metadata: Metadata = { title: "Appel" };

export default function Page(props: PageProps<"/appel/[id]">) {
  return (
    <Suspense fallback={<><div className="skeleton mb-6 h-12 w-80" /><TableSkeleton rows={12} /></>}>
      <RollCall params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

async function RollCall({ params, searchParams }: { params: PageProps<"/appel/[id]">["params"]; searchParams: PageProps<"/appel/[id]">["searchParams"] }) {
  const { id } = await params;
  const sp = await searchParams;
  const day = isIsoDay(sp.date) ? sp.date : lastSchoolDay(today());
  const v = await getViewer();
  const sheet = await getRollCallSheet(v, id, day);
  const { slot } = sheet;
  const back = manageAttendance(v) ? { href: `/vie-scolaire?date=${day}`, label: "Vie scolaire" } : { href: `/accueil?date=${day}`, label: "Cours du jour" };

  return (
    <>
      <PageHeader back={back} eyebrow={`Appel · ${longDay(day)} · ${hourLabel(slot.startsAt)}–${hourLabel(slot.endsAt)}`} title={<>{slot.className} <span className="text-muted">· {slot.subject}</span></>}>
        <StateBadge state={slot.state} />
      </PageHeader>

      {sp.ok && <div className="alert alert-info mb-4" role="status"><b>✓</b><span>Appel enregistré. Les absences et retards sont transmis à la vie scolaire.</span></div>}
      {slot.validatedAt && (
        <p className="mb-4 text-sm text-muted">
          Appel validé le {fmtDateTime(slot.validatedAt)}{sheet.validatedBy ? ` par ${sheet.validatedBy}` : ""}. Vous pouvez le modifier : les entrées de cet appel seront remplacées.
        </p>
      )}
      {slot.state === "prof_absent" && <div className="alert alert-warn mb-4"><b>!</b><span>{slot.teacher} est déclaré(e) absent(e) ce jour : l&apos;appel n&apos;est pas attendu, sauf remplacement.</span></div>}

      {sheet.open ? (
        <RollCallSheet
          key={slot.validatedAt?.toISOString() ?? "new"}
          seanceId={slot.id}
          day={day}
          validated={!!slot.validatedAt}
          students={sheet.students}
          primary={slot.subject === "Classe"}
        />
      ) : (
        <div className="card text-sm text-muted">L&apos;appel s&apos;ouvre dix minutes avant le début de la séance ({hourLabel(slot.startsAt)}).</div>
      )}
    </>
  );
}
