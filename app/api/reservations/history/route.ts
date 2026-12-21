import { NextRequest, NextResponse } from "next/server";
import { getReservationSummariesByCodes } from "@/lib/db";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const BOOKING_CODE_RE = /^EMR-[A-Z0-9-]+$/;

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const rl = checkRateLimit(`res-history:${ip}`, 30, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Terlalu banyak permintaan. Coba lagi sebentar." },
        { status: 429 }
      );
    }

    const body = (await req.json().catch(() => ({}))) as { codes?: unknown };
    if (!Array.isArray(body.codes)) {
      return NextResponse.json(
        { error: "Daftar kode booking tidak valid." },
        { status: 400 }
      );
    }

    const cleaned = Array.from(
      new Set(
        body.codes
          .filter((c): c is string => typeof c === "string")
          .map((c) => c.trim().toUpperCase())
          .filter((c) => c.length >= 6 && c.length <= 32 && BOOKING_CODE_RE.test(c))
      )
    ).slice(0, 20);

    if (cleaned.length === 0) {
      return NextResponse.json({ reservations: [] });
    }

    const reservations = await getReservationSummariesByCodes(cleaned);
    return NextResponse.json({ reservations });
  } catch (err) {
    console.error("Reservation history lookup error:", err);
    return NextResponse.json(
      { error: "Gagal menyinkronkan riwayat reservasi." },
      { status: 500 }
    );
  }
}
