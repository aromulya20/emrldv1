import { NextRequest, NextResponse } from "next/server";
import { setAdminSessionCookie } from "@/lib/auth";
import { authenticateAdminUser } from "@/lib/db/admin-users";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const rl = checkRateLimit(`login:${ip}`, 12, 15 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      {
        error: `Terlalu banyak percobaan login. Silakan coba lagi dalam ${rl.retryAfterSec} detik.`,
      },
      { status: 429 }
    );
  }

  try {
    const body = (await req.json()) as {
      username?: string;
      password?: string;
    };
    const username = String(body.username || "").trim();
    const password = String(body.password || "");

    const user = await authenticateAdminUser(username, password);
    if (!user) {
      return NextResponse.json(
        { error: "Username atau password tidak sesuai, atau akun nonaktif." },
        { status: 401 }
      );
    }

    await setAdminSessionCookie({
      id: user.id,
      username: user.username,
      role: user.role,
    });
    return NextResponse.json({ ok: true, user });
  } catch {
    return NextResponse.json({ error: "Login gagal." }, { status: 400 });
  }
}
