import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createReservationFromLock, readDb } from "@/lib/db";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { isSafeMediaUrl } from "@/lib/security";
import { getOperationalStatus } from "@/lib/time";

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
  paymentProofUrl: z
    .string()
    .min(1, "Bukti transfer wajib diunggah.")
    .refine((v) => isSafeMediaUrl(v), "URL bukti transfer tidak valid."),
  customerNote: z.string().max(300).optional(),
});

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const rl = checkRateLimit(`res:${ip}`, 15, 10 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak percobaan reservasi. Coba lagi nanti." },
      { status: 429 }
    );
  }

  try {
    const db = await readDb();
    const op = getOperationalStatus(db.settings);
    if (!op.isOpen) {
      return NextResponse.json({ error: op.message }, { status: 403 });
    }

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
