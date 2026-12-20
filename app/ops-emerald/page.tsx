import type { Metadata } from "next";
import { isAdminAuthenticated } from "@/lib/auth";
import { readDb } from "@/lib/db";
import { getDatabaseUrl } from "@/lib/db/postgres-store";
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
  const authed = await isAdminAuthenticated();
  if (!authed) {
    return <AdminLoginForm />;
  }

  const db = await readDb();
  const nowMs = Date.now();
  const activeLocks = db.seatLocks.filter(
    (l) => new Date(l.expiresAt).getTime() > nowMs
  );
  const lockedSeatsTotal = activeLocks.reduce(
    (sum, l) => sum + l.seatCount,
    0
  );

  return (
    <AdminDashboard
      initialData={{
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
