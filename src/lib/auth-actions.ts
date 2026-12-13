"use server";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, isDemo, withTenant } from "@/db/client";
import * as s from "@/db/schema";
import { clearSession, setSession } from "@/lib/session";

/** Connexion de démonstration : choix d'un profil fictif. Désactivée hors démo. */
export async function demoLogin(formData: FormData) {
  if (!isDemo()) throw new Error("Connexion de démonstration désactivée.");
  const membershipId = z.uuid().parse(formData.get("membershipId"));
  const db = await getDb();
  const [m] = await db.select().from(s.membership).where(eq(s.membership.id, membershipId));
  if (!m?.demoLabel) throw new Error("Profil inconnu");
  await withTenant({ schoolId: m.schoolId, userId: m.userId }, (tx) =>
    tx.insert(s.auditLog).values({ schoolId: m.schoolId, userId: m.userId, role: m.role, action: "auth.login", entity: "session", meta: { mode: "demo" } }),
  );
  await setSession({ membershipId });
  redirect("/accueil");
}

export async function logout() {
  await clearSession();
  redirect("/connexion");
}
