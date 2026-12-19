import { NextRequest, NextResponse } from "next/server";
import { setAdminSessionCookie, verifyAdminCredentials } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      username?: string;
      password?: string;
    };
    const username = String(body.username || "").trim();
    const password = String(body.password || "");

    if (!verifyAdminCredentials(username, password)) {
      return NextResponse.json(
        { error: "Username atau password tidak sesuai." },
        { status: 401 }
      );
    }

    await setAdminSessionCookie(username);
    return NextResponse.json({ ok: true, username });
  } catch {
    return NextResponse.json({ error: "Login gagal." }, { status: 400 });
  }
}
