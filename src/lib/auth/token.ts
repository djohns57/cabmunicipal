// Session token: an HS256 JWT in an httpOnly cookie. Pure functions so the
// proxy (edge-safe) and server code share one implementation.
import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE = "cmi_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;

export type SessionClaims = { sub: string; email: string };

function key(secret: string | undefined) {
  if (!secret || secret.length < 32) {
    throw new Error("SESSION_SECRET must be set and at least 32 characters");
  }
  return new TextEncoder().encode(secret);
}

export async function signSession(claims: SessionClaims, secret = process.env.SESSION_SECRET, now = new Date()) {
  const iat = Math.floor(now.getTime() / 1000);
  return new SignJWT({ email: claims.email })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(claims.sub)
    .setIssuedAt(iat)
    .setExpirationTime(iat + SESSION_TTL_SECONDS)
    .setIssuer("cabmunicipal")
    .sign(key(secret));
}

export async function verifySession(
  token: string | undefined,
  secret = process.env.SESSION_SECRET,
): Promise<SessionClaims | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key(secret), { issuer: "cabmunicipal", algorithms: ["HS256"] });
    if (typeof payload.sub !== "string" || typeof payload.email !== "string") return null;
    return { sub: payload.sub, email: payload.email };
  } catch {
    return null;
  }
}
