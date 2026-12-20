import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { readDb } from "@/lib/db";
import { getDatabaseUrl } from "@/lib/db/postgres-store";
import { getBlobEnvKeyNames, isBlobConfigured } from "@/lib/storage";
import { getOperationalStatus, getTodayWib, getTomorrowWib } from "@/lib/time";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const db = await readDb();
    const nowMs = Date.now();
    const activeLocks = db.seatLocks.filter(
      (l) => new Date(l.expiresAt).getTime() > nowMs
    );
    const lockedSeatsTotal = activeLocks.reduce(
      (sum, l) => sum + l.seatCount,
      0
    );

    return NextResponse.json({
      settings: db.settings,
      operational: getOperationalStatus(db.settings),
      todayWib: getTodayWib(),
      tomorrowWib: getTomorrowWib(),
      storageMode: {
        database: getDatabaseUrl() ? "neon-postgres" : "local-json",
        uploads: isBlobConfigured() ? "vercel-blob" : "local-disk",
        blobEnvKeys: getBlobEnvKeyNames(),
      },
      activeLocksCount: lockedSeatsTotal,
      activeLocks,
      bankAccounts: [...db.bankAccounts].sort((a, b) => a.sortOrder - b.sortOrder),
      locations: [...db.locations].sort((a, b) => a.sortOrder - b.sortOrder),
      menuItems: [...db.menuItems].sort((a, b) => a.sortOrder - b.sortOrder),
      promoAssets: [...db.promoAssets].sort((a, b) => a.sortOrder - b.sortOrder),
      reservations: db.reservations,
      backupLogs: db.backupLogs,
    });
  } catch (err) {
    console.error("Admin overview error:", err);
    return NextResponse.json(
      { error: "Gagal memuat data panel admin." },
      { status: 500 }
    );
  }
}
