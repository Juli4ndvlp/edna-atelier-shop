import "server-only";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "crypto";
import { and, eq, gt, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { rateLimitBuckets } from "@/db/schema";

const isProd = process.env.NODE_ENV === "production";
const COOKIE = isProd ? "__Host-edna_atelier_admin" : "edna_atelier_admin";
const SESSION_TTL_MS = 1000 * 60 * 60 * 8;
const REVOKED_KEY_PREFIX = "revoked-admin:";
const REJECTED_PRODUCTION_PASSWORDS = new Set(["CambiaEstaClaveSeguraEdna2026!"]);

function adminPassword(): string | null {
  const pw = process.env.ADMIN_PASSWORD?.trim();
  if (
    pw &&
    (!isProd || (pw.length >= 16 && !REJECTED_PRODUCTION_PASSWORDS.has(pw)))
  ) {
    return pw;
  }
  if (!isProd) return "edna-dev-local";
  return null;
}

function passwordVersion(password: string): string {
  return createHash("sha256").update(`edna-pwv:${password}`).digest("hex").slice(0, 16);
}

function sessionSecret(): string | null {
  const explicit = process.env.ADMIN_SESSION_SECRET?.trim();
  const pw = adminPassword();
  if (isProd) {
    if (!explicit || explicit.length < 32 || (pw && explicit === pw)) return null;
    return explicit;
  }
  if (explicit && explicit.length >= 16) return explicit;
  if (!pw) return null;
  return createHash("sha256").update(`edna-atelier-session:${pw}`).digest("hex");
}

function signPayload(payloadB64: string, secret: string): string {
  return createHmac("sha256", secret).update(payloadB64).digest("base64url");
}

type SessionPayload = {
  iat?: number;
  exp?: number;
  nonce?: string;
  pwv?: string;
};

function verifySessionCookie(
  value: string | undefined,
  secret: string,
  expectedPwVersion: string,
): SessionPayload | null {
  if (!value) return null;
  const parts = value.split(".");
  if (parts.length !== 2) return null;
  const [payloadB64, sig] = parts;
  if (!payloadB64 || !sig) return null;

  const expectedSig = signPayload(payloadB64, secret);
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8")) as SessionPayload;
    if (
      typeof parsed.exp !== "number" ||
      parsed.exp <= Date.now() ||
      typeof parsed.nonce !== "string" ||
      !/^[a-f0-9]{24}$/.test(parsed.nonce) ||
      typeof parsed.pwv !== "string" ||
      parsed.pwv.length !== expectedPwVersion.length
    ) {
      return null;
    }
    if (!timingSafeEqual(Buffer.from(parsed.pwv), Buffer.from(expectedPwVersion))) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function createSessionToken(): string | null {
  const secret = sessionSecret();
  const pw = adminPassword();
  if (!secret || !pw) return null;
  const payload = JSON.stringify({
    iat: Date.now(),
    exp: Date.now() + SESSION_TTL_MS,
    nonce: randomBytes(12).toString("hex"),
    pwv: passwordVersion(pw),
  });
  const payloadB64 = Buffer.from(payload).toString("base64url");
  const sig = signPayload(payloadB64, secret);
  return `${payloadB64}.${sig}`;
}

export function isAdminConfigured(): boolean {
  return adminPassword() !== null && sessionSecret() !== null;
}

export function checkPassword(input: string): boolean {
  const expected = adminPassword();
  if (!expected) return false;
  const a = createHash("sha256").update(input).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

export async function setAdminCookie() {
  const token = createSessionToken();
  if (!token) throw new Error("Credenciales de admin no configuradas correctamente");
  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isProd,
    path: "/",
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  });
}

export async function revokeCurrentAdminSession(): Promise<void> {
  const secret = sessionSecret();
  const pw = adminPassword();
  if (!secret || !pw || !db) return;
  const jar = await cookies();
  const parsed = verifySessionCookie(jar.get(COOKIE)?.value, secret, passwordVersion(pw));
  if (!parsed?.nonce || !parsed.exp) return;

  try {
    await db
      .insert(rateLimitBuckets)
      .values({
        key: `${REVOKED_KEY_PREFIX}${parsed.nonce}`,
        count: 1,
        resetAt: new Date(parsed.exp),
      })
      .onConflictDoUpdate({
        target: rateLimitBuckets.key,
        set: { count: 1, resetAt: new Date(parsed.exp) },
      });
  } catch (err) {
    console.error("admin session revocation failed", err);
  }
}

export async function clearAdminCookie() {
  const jar = await cookies();
  jar.set(COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: isProd,
    path: "/",
    maxAge: 0,
  });
}

export async function isAdmin(): Promise<boolean> {
  const secret = sessionSecret();
  const pw = adminPassword();
  if (!secret || !pw) return false;
  const jar = await cookies();
  const parsed = verifySessionCookie(jar.get(COOKIE)?.value, secret, passwordVersion(pw));
  if (!parsed?.nonce) return false;

  if (db) {
    try {
      const [revoked] = await db
        .select({ key: rateLimitBuckets.key })
        .from(rateLimitBuckets)
        .where(
          and(
            eq(rateLimitBuckets.key, `${REVOKED_KEY_PREFIX}${parsed.nonce}`),
            gt(rateLimitBuckets.resetAt, sql`now()`),
          ),
        )
        .limit(1);
      if (revoked) return false;
    } catch (err) {
      // Sin la tabla (42P01) la revocación no está disponible; en producción
      // cualquier otro fallo debe cerrar la sesión en lugar de dejarla pasar.
      if (!isProd) return true;
      if ((err as { code?: string })?.code !== "42P01") return false;
    }
  }
  return true;
}

export async function requireAdmin() {
  if (!(await isAdmin())) redirect("/admin/login");
}
