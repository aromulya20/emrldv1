import { NextResponse } from "next/server";
import { getCurrentAdminUser } from "@/lib/auth";
import { readDb } from "@/lib/db";
import { listAdminUsers } from "@/lib/db/admin-users";
import { getDatabaseUrl } from "@/lib/db/postgres-store";
import { hasAdminPermission } from "@/lib/permissions";
import { getBlobEnvKeyNames, isBlobConfigured } from "@/lib/storage";
import { getOperationalStatus, getTodayWib, getTomorrowWib } from "@/lib/time";

export const dynamic = "force-dynamic";

export async function GET() {
  const currentUser = await getCurrentAdminUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const [db, adminUsers] = await Promise.all([
      readDb(),
      currentUser.role === "master" ? listAdminUsers() : Promise.resolve([]),
    ]);
    const nowMs = Date.now();
    const activeLocks = db.seatLocks.filter(
      (l) => new Date(l.expiresAt).getTime() > nowMs
    );
    const lockedSeatsTotal = activeLocks.reduce(
      (sum, l) => sum + l.seatCount,
      0
    );

    const canManageBackup = hasAdminPermission(currentUser, "backup");
    const safeSettings = canManageBackup
      ? db.settings
      : {
          ...db.settings,
          googleSheetsWebhookUrl: "",
          googleSheetsBackupSecret: "",
        };

    return NextResponse.json({
      currentUser,
      adminUsers,
      settings: safeSettings,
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
