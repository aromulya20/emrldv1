import { NextRequest, NextResponse } from "next/server";
import { getLocationsForDate } from "@/lib/db";
import { getTodayWib, isValidDateStr } from "@/lib/time";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = req.nextUrl;
    const dateParam = searchParams.get("date") || getTodayWib();
    if (!isValidDateStr(dateParam)) {
      return NextResponse.json(
        { error: "Format tanggal tidak valid." },
        { status: 400 }
      );
    }
    const sessionToken = searchParams.get("sessionToken") || undefined;
    const locations = await getLocationsForDate(dateParam, sessionToken);
    return NextResponse.json({ date: dateParam, locations });
  } catch (err) {
    console.error("Locations error:", err);
    return NextResponse.json(
      { error: "Gagal memuat kelompok lokasi." },
      { status: 500 }
    );
  }
}
