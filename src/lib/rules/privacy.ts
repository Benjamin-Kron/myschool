/** Familles et confidentialité (brief §4 Familles, master data §3.2 et §9). */

export type GuardianLink = {
  personId: string;
  residence: "principale" | "alternee" | "aucune";
  parentalAuthority: boolean;
  canSeeReports: boolean;
  canSeeGrades: boolean;
  canSeeAbsences: boolean;
  canSeeInvoices: boolean;
  canReceiveMessages: boolean;
  startsOn: string;
  endsOn: string | null;
};

export type Topic = "bulletins" | "notes" | "absences" | "factures" | "messages";

const RIGHT: Record<Topic, keyof GuardianLink> = {
  bulletins: "canSeeReports",
  notes: "canSeeGrades",
  absences: "canSeeAbsences",
  factures: "canSeeInvoices",
  messages: "canReceiveMessages",
};

export const isActive = (l: Pick<GuardianLink, "startsOn" | "endsOn">, today: string) =>
  l.startsOn <= today && (l.endsOn === null || l.endsOn >= today);

/** Destinataires d'un envoi : liens actifs ayant le droit correspondant. Un parent sans droit n'est pas notifié. */
export function recipients(links: GuardianLink[], topic: Topic, today: string): string[] {
  return links.filter((l) => isActive(l, today) && l[RIGHT[topic]] === true).map((l) => l.personId);
}

/** Garde alternée ou droits différents entre responsables : avertir avant tout envoi. */
export function custodyWarning(links: GuardianLink[], today: string): string | null {
  const active = links.filter((l) => isActive(l, today));
  if (active.some((l) => l.residence === "alternee")) {
    return "Garde alternée : vérifiez les destinataires avant tout envoi.";
  }
  const topics = Object.keys(RIGHT) as Topic[];
  const uneven = topics.some((t) => new Set(active.map((l) => l[RIGHT[t]])).size > 1);
  return uneven ? "Droits différents entre responsables : vérifiez les destinataires avant tout envoi." : null;
}

export type ConsentEvent = { kind: string; granted: boolean; signedAt: string; expiresOn?: string | null };

/** État courant d'un consentement : la décision la plus récente, non expirée. */
export function currentConsent(events: ConsentEvent[], kind: string, today: string): boolean | null {
  const last = events
    .filter((e) => e.kind === kind)
    .sort((a, b) => a.signedAt.localeCompare(b.signedAt))
    .at(-1);
  if (!last) return null;
  if (last.expiresOn && last.expiresOn < today) return null;
  return last.granted;
}

/** Pas de SMS sans consentement explicite. */
export function canSendSms(events: ConsentEvent[], today: string): boolean {
  return currentConsent(events, "sms", today) === true;
}
