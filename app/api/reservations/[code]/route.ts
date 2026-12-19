import { NextRequest, NextResponse } from "next/server";
import { getPublicBootstrap, getReservationByCode } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await context.params;
    const [reservation, bootstrap] = await Promise.all([
      getReservationByCode(code),
      getPublicBootstrap(),
    ]);

    if (!reservation) {
      return NextResponse.json(
        { error: "Bukti pemesanan dengan kode tersebut tidak ditemukan." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      reservation,
      restaurant: bootstrap.settings,
    });
  } catch (err) {
    console.error("Get reservation error:", err);
    return NextResponse.json(
      { error: "Gagal memuat bukti pemesanan." },
      { status: 500 }
    );
  }
}
