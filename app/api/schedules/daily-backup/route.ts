import crypto from "crypto";
import { NextResponse } from "next/server";
import { runSpreadsheetBackup } from "@/lib/backup";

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
 * Scheduled backup route executed daily at 22:00 WIB (Asia/Jakarta).
 * Configured via `vercel.json` using a path schedule target and protected by `CRON_SECRET`.
 */
export async function POST(request: Request) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let executionId = "";
  try {
    const body = (await request.json().catch(() => null)) as {
      executionId?: string;
    } | null;
    if (body && typeof body.executionId === "string") {
      executionId = body.executionId;
    }
  } catch {
    executionId = "";
  }

  const log = await runSpreadsheetBackup({
    trigger: "scheduled",
    executionId,
  });

  return NextResponse.json({ ok: true, log });
}
