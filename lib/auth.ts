import crypto from "crypto";
import { cookies, headers } from "next/headers";
import { getActiveAdminUserById } from "./db/admin-users";
import { hasAdminPermission, isMasterAdmin } from "./permissions";
import type { AdminPermission, AdminRole, PublicAdminUser } from "./types";

export const ADMIN_COOKIE_NAME = "emr_admin_sess";
const SESSION_TTL_SECONDS = 60 * 60 * 24; // 24 hours

function getSecret(): string {
  return (
    process.env.SESSION_SECRET ||
    "emerald-dev-only-session-secret-change-in-production-32chars"
  );
}

export function createAdminSessionToken(user: {
  id: string;
  username: string;
  role: AdminRole;
}): string {
  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
  const payload = Buffer.from(
    JSON.stringify({ id: user.id, u: user.username, r: user.role, exp })
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSecret())
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyAdminSessionToken(
  token: string | undefined | null
): { id: string; username: string; role: AdminRole } | null {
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
    ) as { id?: string; u?: string; r?: AdminRole; exp?: number };
    if (!decoded.u || !decoded.exp) return null;
    if (decoded.exp < Math.floor(Date.now() / 1000)) return null;
    return {
      id: decoded.id || "usr-master-default",
      username: decoded.u,
      role: decoded.r === "admin" ? "admin" : "master",
    };
  } catch {
    return null;
  }
}

export async function getCurrentAdminUser(): Promise<PublicAdminUser | null> {
  const store = await cookies();
  const token = store.get(ADMIN_COOKIE_NAME)?.value;
  const session = verifyAdminSessionToken(token);
  if (!session) return null;
  return getActiveAdminUserById(session.id);
}

export async function isAdminAuthenticated(): Promise<boolean> {
  return Boolean(await getCurrentAdminUser());
}

export async function hasCurrentAdminPermission(
  permission: AdminPermission
): Promise<{ user: PublicAdminUser | null; allowed: boolean }> {
  const user = await getCurrentAdminUser();
  if (!user) return { user: null, allowed: false };
  return { user, allowed: hasAdminPermission(user, permission) };
}

export async function getCurrentMasterAdmin(): Promise<PublicAdminUser | null> {
  const user = await getCurrentAdminUser();
  return isMasterAdmin(user) ? user : null;
}

export async function setAdminSessionCookie(user: {
  id: string;
  username: string;
  role: AdminRole;
}): Promise<void> {
  const [store, hdrs] = await Promise.all([cookies(), headers()]);
  const proto = hdrs.get("x-forwarded-proto") || "";
  const isHttps = proto === "https" || Boolean(process.env.VERCEL);
  const token = createAdminSessionToken(user);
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
