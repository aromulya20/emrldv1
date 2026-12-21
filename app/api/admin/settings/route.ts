import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { hasCurrentAdminPermission } from "@/lib/auth";
import { updateSettings } from "@/lib/db";

export const dynamic = "force-dynamic";

const settingsSchema = z.object({
  restaurantName: z.string().trim().min(2).max(80).optional(),
  tagline: z.string().trim().max(160).optional(),
  address: z.string().trim().max(240).optional(),
  adminWhatsapp: z.string().trim().min(8).max(20).optional(),
  minDpPercent: z.number().int().min(10).max(100).optional(),
  openHourWib: z.number().int().min(0).max(23).optional(),
  closeHourWib: z.number().int().min(1).max(24).optional(),
  lockMinutes: z.number().int().min(5).max(30).optional(),
  operationalMode: z.enum(["auto", "force_open", "force_closed"]).optional(),
  googleSheetsWebhookUrl: z.string().trim().max(400).optional(),
  googleSheetsBackupSecret: z.string().trim().max(120).optional(),
});

export async function PATCH(req: NextRequest) {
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
  try {
    const body = await req.json();
    const parsed = settingsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Pengaturan tidak valid." },
        { status: 400 }
      );
    }
    if (
      parsed.data.openHourWib !== undefined &&
      parsed.data.closeHourWib !== undefined &&
      parsed.data.openHourWib >= parsed.data.closeHourWib
    ) {
      return NextResponse.json(
        { error: "Jam buka harus lebih awal daripada jam tutup." },
        { status: 400 }
      );
    }
    const settings = await updateSettings(parsed.data);
    return NextResponse.json({ settings });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal menyimpan pengaturan." },
      { status: 400 }
    );
  }
}
