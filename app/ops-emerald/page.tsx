import type { Metadata } from "next";
import { getCurrentAdminUser } from "@/lib/auth";
import { readDb } from "@/lib/db";
import { listAdminUsers } from "@/lib/db/admin-users";
import { getDatabaseUrl } from "@/lib/db/postgres-store";
import { hasAdminPermission } from "@/lib/permissions";
import { isBlobConfigured, getBlobEnvKeyNames } from "@/lib/storage";
import { getOperationalStatus, getTodayWib, getTomorrowWib } from "@/lib/time";
import AdminDashboard from "@/components/admin/AdminDashboard";
import AdminLoginForm from "@/components/admin/AdminLoginForm";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Panel Pengelola",
  robots: { index: false, follow: false },
};

export default async function HiddenAdminPage() {
  const currentUser = await getCurrentAdminUser();
  if (!currentUser) {
    return <AdminLoginForm />;
  }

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

  return (
    <AdminDashboard
      initialData={{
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
        bankAccounts: [...db.bankAccounts].sort(
          (a, b) => a.sortOrder - b.sortOrder
        ),
        locations: [...db.locations].sort((a, b) => a.sortOrder - b.sortOrder),
        menuItems: [...db.menuItems].sort((a, b) => a.sortOrder - b.sortOrder),
        promoAssets: [...db.promoAssets].sort(
          (a, b) => a.sortOrder - b.sortOrder
        ),
        reservations: db.reservations,
        backupLogs: db.backupLogs,
      }}
    />
  );
}
