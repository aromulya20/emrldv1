import { NextRequest, NextResponse } from "next/server";
import { hasCurrentAdminPermission } from "@/lib/auth";
import { buildReservationsExcelHtml } from "@/lib/backup";
import { readDb } from "@/lib/db";
import { getTodayWib } from "@/lib/time";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { user, allowed } = await hasCurrentAdminPermission("backup");
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!allowed) {
    return NextResponse.json(
      { error: "Anda tidak memiliki izin Backup & Pengaturan." },
      { status: 403 }
    );
  }

  const dateFilter = req.nextUrl.searchParams.get("date");
  const db = await readDb();
  const rows = dateFilter
    ? db.reservations.filter((r) => r.reservationDate === dateFilter)
    : db.reservations;

  const html = buildReservationsExcelHtml(rows, db.settings.restaurantName);
  const fileName = `laporan-reservasi-${dateFilter || getTodayWib()}.xls`;

  return new NextResponse(html, {
    status: 200,
    headers: {
      "Content-Type": "application/vnd.ms-excel; charset=utf-8",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "no-store",
    },
  });
}
