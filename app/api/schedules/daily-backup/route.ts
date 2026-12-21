import crypto from "crypto";
import { NextResponse } from "next/server";
import { runSpreadsheetBackup } from "@/lib/backup";
import { getWibParts } from "@/lib/time";

export const dynamic = "force-dynamic";

function isAuthorized(request: Request): boolean {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) return false;

  const auth = request.headers.get("authorization") || "";
  const expected = `Bearer ${cronSecret}`;
  const a = Buffer.from(auth);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * Scheduled backup route executed TWICE DAILY at 12:00 WIB & 22:00 WIB (Asia/Jakarta).
 * Configured via `vercel.json` using path schedule targets and protected by `CRON_SECRET`.
 */
export async function POST(request: Request) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let executionId = "";
  let slotLabel = "";
  try {
    const body = (await request.json().catch(() => null)) as {
      executionId?: string;
      name?: string;
    } | null;
    if (body && typeof body.executionId === "string") {
      executionId = body.executionId;
    }
    if (body?.name === "daily-backup-noon") slotLabel = "12:00 WIB";
    else if (body?.name === "daily-backup-night") slotLabel = "22:00 WIB";
  } catch {
    executionId = "";
  }

  if (!slotLabel) {
    const { hour } = getWibParts();
    slotLabel = hour >= 18 || hour < 5 ? "22:00 WIB" : "12:00 WIB";
  }

  const log = await runSpreadsheetBackup({
    trigger: "scheduled",
    executionId: executionId || undefined,
    slotLabel,
  });

  return NextResponse.json({ ok: true, slot: slotLabel, log });
}
