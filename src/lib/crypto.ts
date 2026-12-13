/**
 * Chiffrement applicatif des champs sensibles (santé, pièces d'identité) : AES-256-GCM.
 * Clé : HEALTH_DATA_KEY (32 octets en base64). Sans clé, on n'accepte qu'une base de
 * démonstration en mémoire, avec une clé aléatoire propre au processus.
 */
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const g = globalThis as unknown as { __myschoolDemoKey?: Buffer };

function key(): Buffer {
  const raw = process.env.HEALTH_DATA_KEY;
  if (raw) {
    const k = Buffer.from(raw, "base64");
    if (k.length !== 32) throw new Error("HEALTH_DATA_KEY doit faire 32 octets (base64).");
    return k;
  }
  if (process.env.DATABASE_URL) {
    throw new Error("HEALTH_DATA_KEY manquante : obligatoire avec une base persistante.");
  }
  g.__myschoolDemoKey ??= randomBytes(32);
  return g.__myschoolDemoKey;
}

export function seal(value: unknown): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const ct = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64"), cipher.getAuthTag().toString("base64"), ct.toString("base64")].join(".");
}

export function unseal<T>(sealed: string): T {
  const [v, iv, tag, ct] = sealed.split(".");
  if (v !== "v1") throw new Error("Format chiffré inconnu");
  const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64"));
  decipher.setAuthTag(Buffer.from(tag, "base64"));
  const pt = Buffer.concat([decipher.update(Buffer.from(ct, "base64")), decipher.final()]);
  return JSON.parse(pt.toString("utf8")) as T;
}
