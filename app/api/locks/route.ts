import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  acquireSeatLock,
  getActiveLockByToken,
  readDb,
  releaseSeatLock,
} from "@/lib/db";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { getOperationalStatus } from "@/lib/time";

export const dynamic = "force-dynamic";

const lockSchema = z.object({
  sessionToken: z.string().min(8).max(120),
  customerName: z.string().trim().min(2, "Nama minimal 2 karakter").max(80),
  customerPhone: z
    .string()
    .trim()
    .min(8, "Nomor HP minimal 8 digit")
    .max(20),
  reservationDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal tidak valid"),
  locationId: z.string().min(1, "Pilih kelompok lokasi"),
  seatCount: z.number().int().min(1).max(200),
});

export async function GET(req: NextRequest) {
  const sessionToken = req.nextUrl.searchParams.get("sessionToken");
  if (!sessionToken) {
    return NextResponse.json({ lock: null });
  }
  const lock = await getActiveLockByToken(sessionToken);
  return NextResponse.json({ lock });
}

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const rl = checkRateLimit(`lock:${ip}`, 25, 10 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak permintaan. Mohon tunggu sebentar." },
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
    const parsed = lockSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Data tidak valid." },
        { status: 400 }
      );
    }

    const result = await acquireSeatLock(parsed.data);
    return NextResponse.json(result);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal mengunci kursi.";
    return NextResponse.json({ error: message }, { status: 409 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const sessionToken = req.nextUrl.searchParams.get("sessionToken");
    if (sessionToken) {
      await releaseSeatLock(sessionToken);
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Release lock error:", err);
    return NextResponse.json(
      { error: "Gagal melepas kunci kursi." },
      { status: 500 }
    );
  }
}
