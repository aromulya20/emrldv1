import { NextRequest, NextResponse } from "next/server";
import { getDateQuotas } from "@/lib/db";
import { getTodayWib, isValidDateStr } from "@/lib/time";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = req.nextUrl;
    const startParam = searchParams.get("start") || getTodayWib();
    const start = isValidDateStr(startParam) ? startParam : getTodayWib();
    const daysRaw = Number(searchParams.get("days") || "14");
    const days = Math.min(Math.max(Number.isFinite(daysRaw) ? daysRaw : 14, 1), 31);
    const sessionToken = searchParams.get("sessionToken") || undefined;

    const quotas = await getDateQuotas(start, days, sessionToken);
    return NextResponse.json({ start, days, quotas });
  } catch (err) {
    console.error("Availability error:", err);
    return NextResponse.json(
      { error: "Gagal memuat kuota tanggal." },
      { status: 500 }
    );
  }
}
