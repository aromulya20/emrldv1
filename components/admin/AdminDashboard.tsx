"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  ChefHat,
  ClipboardCheck,
  DatabaseBackup,
  Lock,
  LogOut,
  MapPin,
  RefreshCw,
} from "lucide-react";
import BackupSettingsTab from "./BackupSettingsTab";
import KitchenSummaryTab from "./KitchenSummaryTab";
import LocationsTab from "./LocationsTab";
import MenuPromoTab from "./MenuPromoTab";
import ReservationsTab from "./ReservationsTab";
import type { AdminOverviewData } from "./types";

type AdminTab = "reservations" | "kitchen" | "locations" | "menu" | "backup";

export default function AdminDashboard({
  initialData,
}: {
  initialData: AdminOverviewData;
}) {
  const router = useRouter();
  const [data, setData] = useState<AdminOverviewData>(initialData);
  const [tab, setTab] = useState<AdminTab>("reservations");
  const [refreshing, setRefreshing] = useState(false);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await fetch("/api/admin/overview", { cache: "no-store" });
      if (res.status === 401) {
        router.refresh();
        return;
      }
      const next = (await res.json()) as AdminOverviewData;
      setData(next);
    } finally {
      setRefreshing(false);
    }
  }, [router]);

  const handleLogout = async () => {
    await fetch("/api/admin/logout", { method: "POST" });
    router.refresh();
  };

  const pendingCount = data.reservations.filter(
    (r) => r.status === "pending"
  ).length;

  const navItems: {
    id: AdminTab;
    label: string;
    short: string;
    icon: typeof ClipboardCheck;
    badge?: number;
  }[] = [
    {
      id: "reservations",
      label: "Validasi Pesanan",
      short: "Pesanan",
      icon: ClipboardCheck,
      badge: pendingCount || undefined,
    },
    {
      id: "kitchen",
      label: "Ringkasan Besok",
      short: "Dapur",
      icon: ChefHat,
    },
    {
      id: "locations",
      label: "Kelompok Tempat",
      short: "Tempat",
      icon: MapPin,
    },
    {
      id: "menu",
      label: "Menu & Poster",
      short: "Menu",
      icon: BookOpen,
    },
    {
      id: "backup",
      label: "Backup & Atur",
      short: "Backup",
      icon: DatabaseBackup,
    },
  ];

  return (
    <div className="min-h-dvh bg-[#faf8f4] flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 bg-[#0f4c3a] text-white shrink-0 sticky top-0 h-dvh no-print">
        <div className="p-5 border-b border-white/10">
          <p className="text-[10px] uppercase tracking-[0.2em] text-[#f3cf92] font-bold">
            Panel Admin
          </p>
          <h1 className="font-serif text-xl font-bold mt-0.5 truncate">
            {data.settings.restaurantName}
          </h1>
          <p className="text-[11px] text-[#c7dcd3] mt-1 inline-flex items-center gap-1">
            <span
              className={`h-2 w-2 rounded-full ${
                data.operational.isOpen ? "bg-emerald-400" : "bg-rose-400"
              }`}
            />
            {data.operational.isOpen ? "Buka" : "Tutup"} · {data.operational.currentTimeWib} WIB
          </p>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
                  active
                    ? "bg-white text-[#0f4c3a] shadow-xs"
                    : "text-[#d9e6e0] hover:bg-white/10"
                }`}
              >
                <span className="inline-flex items-center gap-2.5">
                  <Icon className="h-4 w-4" />
                  {item.label}
                </span>
                {item.badge ? (
                  <span className="h-5 min-w-5 px-1.5 rounded-full bg-amber-500 text-white text-[11px] font-bold flex items-center justify-center">
                    {item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/10 space-y-2">
          <div className="rounded-xl bg-white/10 px-3 py-2 text-[11px] flex items-center gap-2 text-[#e1ece7]">
            <Lock className="h-3.5 w-3.5 text-[#f3cf92]" />
            <span>{data.activeLocksCount} kursi sedang dikunci</span>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full h-9 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold flex items-center justify-center gap-1.5"
          >
            <LogOut className="h-3.5 w-3.5" />
            Keluar
          </button>
        </div>
      </aside>

      {/* Mobile Top Bar */}
      <header className="lg:hidden sticky top-0 z-30 bg-[#0f4c3a] text-white px-4 h-14 flex items-center justify-between no-print">
        <div className="min-w-0">
          <h1 className="font-serif text-base font-bold truncate">
            {data.settings.restaurantName} · Admin
          </h1>
          <p className="text-[10px] text-[#c7dcd3]">
            {data.operational.isOpen ? "Buka" : "Tutup"} · {data.operational.currentTimeWib} WIB · {data.activeLocksCount} lock aktif
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void refresh()}
            className="h-8 w-8 rounded-lg bg-white/15 flex items-center justify-center"
            aria-label="Muat ulang"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="h-8 w-8 rounded-lg bg-white/15 flex items-center justify-center"
            aria-label="Keluar"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 p-4 sm:p-6 pb-24 lg:pb-10 max-w-6xl w-full mx-auto">
        {data.storageMode.database !== "neon-postgres" ||
        data.storageMode.uploads !== "vercel-blob" ? (
          <div className="mb-4 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900 space-y-1 no-print">
            <p className="font-bold">
              ⚠️ Penyimpanan Permanen Belum Lengkap
            </p>
            <p>
              {data.storageMode.database !== "neon-postgres"
                ? "Database Neon Postgres belum terhubung (DATABASE_URL kosong). Di Vercel, pesanan baru tidak akan sinkron antar-halaman/admin sampai Neon Postgres dihubungkan di tab Storage lalu di-Redeploy. "
                : ""}
              {data.storageMode.uploads !== "vercel-blob"
                ? "Vercel Blob belum terhubung (BLOB_READ_WRITE_TOKEN / BLOB_STORE_ID kosong), sehingga gambar bukti transfer disimpan sementara."
                : ""}
            </p>
          </div>
        ) : null}

        <div className="hidden lg:flex justify-end mb-3 no-print">
          <button
            type="button"
            onClick={() => void refresh()}
            className="h-8 px-3 rounded-lg bg-white border border-[#e6dfd3] text-xs font-semibold text-[#5c6b64] hover:text-[#0f4c3a] inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
            Segarkan Data
          </button>
        </div>

        {tab === "reservations" ? (
          <ReservationsTab
            reservations={data.reservations}
            restaurantName={data.settings.restaurantName}
            onRefresh={refresh}
          />
        ) : null}

        {tab === "kitchen" ? (
          <KitchenSummaryTab
            reservations={data.reservations}
            todayWib={data.todayWib}
            tomorrowWib={data.tomorrowWib}
          />
        ) : null}

        {tab === "locations" ? (
          <LocationsTab locations={data.locations} onRefresh={refresh} />
        ) : null}

        {tab === "menu" ? (
          <MenuPromoTab
            menuItems={data.menuItems}
            promoAssets={data.promoAssets}
            onRefresh={refresh}
          />
        ) : null}

        {tab === "backup" ? (
          <BackupSettingsTab
            settings={data.settings}
            operational={data.operational}
            storageMode={data.storageMode}
            bankAccounts={data.bankAccounts}
            backupLogs={data.backupLogs}
            onRefresh={refresh}
          />
        ) : null}
      </main>

      {/* Mobile Bottom Nav */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-[#e6dfd3] pb-safe no-print">
        <div className="grid grid-cols-5 px-1 pt-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`relative flex flex-col items-center justify-center py-1.5 text-[10px] font-semibold ${
                  active ? "text-[#0f4c3a]" : "text-[#7a8680]"
                }`}
              >
                <Icon className="h-5 w-5 mb-0.5" />
                <span>{item.short}</span>
                {item.badge ? (
                  <span className="absolute top-0.5 right-3 h-4 min-w-4 px-1 rounded-full bg-amber-500 text-white text-[9px] font-bold flex items-center justify-center">
                    {item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
