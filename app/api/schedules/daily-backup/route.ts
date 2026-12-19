import { handleSchedule } from "@vercel/schedules";
import { runSpreadsheetBackup } from "@/lib/backup";

export const dynamic = "force-dynamic";

/**
 * Private Vercel Schedule function executed daily at 22:00 WIB (Asia/Jakarta).
 * Configured via `vercel.json` with `experimentalTriggers: [{ type: "schedule/v1beta" }]`.
 * Public HTTP callers are rejected automatically by Vercel's scheduler boundary.
 */
export const POST = handleSchedule(async (metadata) => {
  await runSpreadsheetBackup({
    trigger: "scheduled",
    executionId: metadata.executionId,
  });
});
