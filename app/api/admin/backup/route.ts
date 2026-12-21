import { NextResponse } from "next/server";
import { hasCurrentAdminPermission } from "@/lib/auth";
import { runSpreadsheetBackup } from "@/lib/backup";

export const dynamic = "force-dynamic";

export async function POST() {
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
    const log = await runSpreadsheetBackup({ trigger: "manual" });
    return NextResponse.json({ log });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Backup gagal." },
      { status: 500 }
    );
  }
}
