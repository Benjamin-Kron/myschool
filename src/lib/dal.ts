/**
 * Couche d'accès aux données (DAL) : toute lecture passe par l'utilisateur courant,
 * vérifié à chaque requête ; le périmètre (classes, enfants) est appliqué par chaque requête.
 */
import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { and, eq, isNull, sql } from "drizzle-orm";
import { getDb, isDemo, usesInMemoryDb, type Tx } from "@/db/client";
import * as s from "@/db/schema";
import { getSession } from "./session";

export type Viewer = {
  membershipId: string;
  userId: string;
  displayName: string;
  role: s.Role;
  schoolName: string;
  schoolCity: string;
  schoolCode: string;
  staffId: string | null;
  personId: string | null;
  studentId: string | null;
  demo: boolean;
  ephemeral: boolean;
};

export const getViewer = cache(async (): Promise<Viewer> => {
  const { membershipId } = await getSession();
  if (!membershipId) redirect("/connexion");
  const db = await getDb();
  const [row] = await db
    .select({
      membershipId: s.membership.id,
      userId: s.membership.userId,
      role: s.membership.role,
      staffId: s.membership.staffId,
      personId: s.membership.personId,
      studentId: s.membership.studentId,
      schoolName: s.school.name,
      schoolCity: s.school.city,
      schoolCode: s.school.code,
      displayName: s.appUser.displayName,
    })
    .from(s.membership)
    .innerJoin(s.school, sql`true`)
    .innerJoin(s.appUser, eq(s.appUser.id, s.membership.userId))
    .where(and(eq(s.membership.id, membershipId), isNull(s.membership.endsOn)))
    .limit(1);
  if (!row) redirect("/connexion");
  return { ...row, demo: isDemo(), ephemeral: usesInMemoryDb() };
});

export async function audit(tx: Tx, v: Viewer, action: string, entity: string, entityId?: string, meta?: Record<string, unknown>) {
  await tx.insert(s.auditLog).values({ userId: v.userId, role: v.role, action, entity, entityId, meta });
}

export function requireRole(v: Viewer, roles: s.Role[]) {
  if (!roles.includes(v.role)) redirect("/accueil?refus=1");
}
