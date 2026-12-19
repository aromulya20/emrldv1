import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { runSpreadsheetBackup } from "@/lib/backup";

export const dynamic = "force-dynamic";

export async function POST() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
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
