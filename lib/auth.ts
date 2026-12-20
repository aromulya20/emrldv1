import crypto from "crypto";
import { cookies, headers } from "next/headers";

export const ADMIN_COOKIE_NAME = "emr_admin_sess";
const SESSION_TTL_SECONDS = 60 * 60 * 24; // 24 hours

function getSecret(): string {
  return (
    process.env.SESSION_SECRET ||
    "emerald-dev-only-session-secret-change-in-production-32chars"
  );
}

export function verifyAdminCredentials(
  username: string,
  password: string
): boolean {
  const expectedUser = (process.env.ADMIN_USERNAME || "admin").trim();
  const expectedPass = (process.env.ADMIN_PASSWORD || "emerald-admin-2026").trim();

  const uA = Buffer.from(username);
  const uB = Buffer.from(expectedUser);
  const pA = Buffer.from(password);
  const pB = Buffer.from(expectedPass);

  const userOk = uA.length === uB.length && crypto.timingSafeEqual(uA, uB);
  const passOk = pA.length === pB.length && crypto.timingSafeEqual(pA, pB);

  return userOk && passOk;
}

export function createAdminSessionToken(username: string): string {
  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
  const payload = Buffer.from(JSON.stringify({ u: username, exp })).toString(
    "base64url"
  );
  const sig = crypto
    .createHmac("sha256", getSecret())
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyAdminSessionToken(
  token: string | undefined | null
): { username: string } | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;

  const expectedSig = crypto
    .createHmac("sha256", getSecret())
    .update(payload)
    .digest("base64url");

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;

  try {
    const decoded = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8")
    ) as { u?: string; exp?: number };
    if (!decoded.u || !decoded.exp) return null;
    if (decoded.exp < Math.floor(Date.now() / 1000)) return null;
    return { username: decoded.u };
  } catch {
    return null;
  }
}

export async function isAdminAuthenticated(): Promise<boolean> {
  const store = await cookies();
  const token = store.get(ADMIN_COOKIE_NAME)?.value;
  return Boolean(verifyAdminSessionToken(token));
}

export async function setAdminSessionCookie(username: string): Promise<void> {
  const [store, hdrs] = await Promise.all([cookies(), headers()]);
  const proto = hdrs.get("x-forwarded-proto") || "";
  const isHttps = proto === "https" || Boolean(process.env.VERCEL);
  const token = createAdminSessionToken(username);
  store.set(ADMIN_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps,
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function clearAdminSessionCookie(): Promise<void> {
  const store = await cookies();
  store.delete(ADMIN_COOKIE_NAME);
}
