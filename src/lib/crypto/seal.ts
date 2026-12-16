// AES-256-GCM sealing for stored secrets (OAuth refresh tokens). The key is
// TOKEN_ENCRYPTION_KEY if set, else derived from SESSION_SECRET with HKDF.
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";

function key(secret = process.env.TOKEN_ENCRYPTION_KEY ?? process.env.SESSION_SECRET): Buffer {
  if (!secret || secret.length < 32) throw new Error("No encryption secret configured");
  return Buffer.from(hkdfSync("sha256", secret, "cabmunicipal", "oauth-token-v1", 32));
}

export function seal(plaintext: string, secret?: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(secret), iv);
  const body = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), body.toString("base64url")].join(".");
}

export function unseal(sealed: string, secret?: string): string {
  const [v, iv, tag, body] = sealed.split(".");
  if (v !== "v1" || !iv || !tag || !body) throw new Error("Unrecognized sealed value");
  const decipher = createDecipheriv("aes-256-gcm", key(secret), Buffer.from(iv, "base64url"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(body, "base64url")), decipher.final()]).toString("utf8");
}
