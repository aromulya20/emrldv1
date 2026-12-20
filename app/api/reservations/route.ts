import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createReservationFromLock } from "@/lib/db";

export const dynamic = "force-dynamic";

const createSchema = z.object({
  sessionToken: z.string().min(8),
  items: z
    .array(
      z.object({
        menuItemId: z.string().min(1),
        quantity: z.number().int().min(1).max(200),
        notes: z.string().max(120).optional(),
      })
    )
    .default([]),
  dpAmount: z.number().positive("Jumlah DP wajib diisi."),
  bankTarget: z.string().trim().min(1, "Pilih bank tujuan transfer.").max(100),
  senderName: z.string().trim().max(80).default(""),
  paymentProofUrl: z.string().min(1, "Bukti transfer wajib diunggah."),
  customerNote: z.string().max(300).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = createSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Data pemesanan tidak lengkap." },
        { status: 400 }
      );
    }

    const reservation = await createReservationFromLock(parsed.data);
    return NextResponse.json({ reservation }, { status: 201 });
  } catch (err) {
    console.error("Create reservation error:", err);
    const message =
      err instanceof Error ? err.message : "Gagal menyimpan reservasi.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
