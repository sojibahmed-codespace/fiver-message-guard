/**
 * Signed admin session tokens (JWT, HS256). No Node-only APIs, so this also
 * runs in middleware (edge runtime).
 */
import { jwtVerify, SignJWT } from "jose";

export const SESSION_COOKIE = "fmg_session";
export const SESSION_DAYS = 7;
/**
 * Readable by the browser ("1" while signed in), so static pages can show a loading avatar
 * instead of flashing "Sign in". Only a UI hint: never use it to decide access.
 */
export const SIGNED_IN_HINT_COOKIE = "fmg_signed_in";

export interface SessionPayload {
  sub: string; // user id
  email: string;
}

function secretKey() {
  const secret = process.env.AUTH_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("AUTH_SECRET is not set. Add a long random value to your environment variables.");
    }
    return new TextEncoder().encode("dev-only-insecure-secret-change-me");
  }
  return new TextEncoder().encode(secret);
}

export async function signSession(payload: SessionPayload): Promise<string> {
  return new SignJWT({ email: payload.email })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DAYS}d`)
    .sign(secretKey());
}

export async function verifySession(token: string | undefined): Promise<SessionPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: ["HS256"] });
    if (!payload.sub || typeof payload.email !== "string") return null;
    return { sub: payload.sub, email: payload.email };
  } catch {
    return null;
  }
}
