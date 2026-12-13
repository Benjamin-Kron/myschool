import "server-only";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { sealData, unsealData } from "iron-session";

export type SessionData = { membershipId?: string };

const COOKIE = "ms_session";
const TTL = 60 * 60 * 8; // 8 h

function password(): string {
  const p = process.env.SESSION_PASSWORD;
  if (p && p.length >= 32) return p;
  if (process.env.NODE_ENV !== "production") return "dev-only-session-password-not-for-production-use";
  throw new Error("SESSION_PASSWORD manquant (32 caractères minimum).");
}

export async function getSession(): Promise<SessionData> {
  // Données personnelles : rendu à la requête uniquement, jamais dans un préchargement.
  await connection();
  const raw = (await cookies()).get(COOKIE)?.value;
  if (!raw) return {};
  try {
    return await unsealData<SessionData>(raw, { password: password(), ttl: TTL });
  } catch {
    return {};
  }
}

export async function setSession(data: SessionData) {
  const sealed = await sealData(data, { password: password(), ttl: TTL });
  (await cookies()).set(COOKIE, sealed, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: TTL,
  });
}

export async function clearSession() {
  (await cookies()).delete(COOKIE);
}
