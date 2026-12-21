import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { hasCurrentAdminPermission } from "@/lib/auth";
import { createAdminManualReservation } from "@/lib/db";

export const dynamic = "force-dynamic";

const manualSchema = z.object({
  customerName: z.string().trim().min(2, "Nama pelanggan minimal 2 karakter.").max(80),
  customerPhone: z.string().trim().min(8, "Nomor HP minimal 8 digit.").max(20),
  reservationDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal tidak valid."),
  locationId: z.string().min(1, "Pilih lokasi."),
  seatCount: z.number().int().min(1).max(200),
  items: z
    .array(
      z.object({
        menuItemId: z.string().min(1),
        quantity: z.number().int().min(1).max(200),
        notes: z.string().max(120).optional(),
      })
    )
    .optional(),
  dpAmount: z.number().min(0),
  bankTarget: z.string().trim().max(100).default(""),
  senderName: z.string().trim().max(80).default(""),
  status: z.enum(["pending", "confirmed", "cancelled"]).default("confirmed"),
  customerNote: z.string().max(300).optional(),
  adminNote: z.string().max(300).optional(),
});

export async function POST(req: NextRequest) {
  const { user, allowed } = await hasCurrentAdminPermission("reservations");
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!allowed) {
    return NextResponse.json(
      { error: "Anda tidak memiliki izin Validasi Pesanan." },
      { status: 403 }
    );
  }

  try {
    const body = await req.json();
    const parsed = manualSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Data tidak valid." },
        { status: 400 }
      );
    }

    const reservation = await createAdminManualReservation(parsed.data);
    return NextResponse.json({ reservation }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal menambah reservasi." },
      { status: 400 }
    );
  }
}
