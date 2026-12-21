"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  ChefHat,
  ClipboardCheck,
  DatabaseBackup,
  LayoutDashboard,
  Lock,
  LogOut,
  MapPin,
  RefreshCw,
  ShieldCheck,
  X,
} from "lucide-react";
import { hasAdminPermission, isMasterAdmin } from "@/lib/permissions";
import { formatTanggalId } from "@/lib/time";
import SiteFooter from "@/components/SiteFooter";
import BackupSettingsTab from "./BackupSettingsTab";
import KitchenSummaryTab from "./KitchenSummaryTab";
import LocationsTab from "./LocationsTab";
import MasterAccessTab from "./MasterAccessTab";
import MenuPromoTab from "./MenuPromoTab";
import OverviewDashboardTab from "./OverviewDashboardTab";
import ReservationsTab from "./ReservationsTab";
import type { AdminOverviewData } from "./types";

type AdminTab =
  | "dashboard"
  | "reservations"
  | "kitchen"
  | "locations"
  | "menu"
  | "backup"
  | "access";

export default function AdminDashboard({
  initialData,
}: {
  initialData: AdminOverviewData;
}) {
  const router = useRouter();
  const [data, setData] = useState<AdminOverviewData>(initialData);
  const [refreshing, setRefreshing] = useState(false);
  const [showLocksModal, setShowLocksModal] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const pendingCount = data.reservations.filter(
    (r) => r.status === "pending"
  ).length;

  const navItems = useMemo(() => {
    const items: {
      id: AdminTab;
      label: string;
      short: string;
      icon: typeof ClipboardCheck;
      badge?: number;
    }[] = [
      {
        id: "dashboard",
        label: "Dashboard",
        short: "Beranda",
        icon: LayoutDashboard,
      },
    ];

    if (hasAdminPermission(data.currentUser, "reservations")) {
      items.push({
        id: "reservations",
        label: "Validasi Pesanan",
        short: "Pesanan",
        icon: ClipboardCheck,
        badge: pendingCount || undefined,
      });
    }
    if (hasAdminPermission(data.currentUser, "kitchen")) {
      items.push({
        id: "kitchen",
        label: "Ringkasan Besok",
        short: "Dapur",
        icon: ChefHat,
      });
    }
    if (hasAdminPermission(data.currentUser, "locations")) {
      items.push({
        id: "locations",
        label: "Kelompok Tempat",
        short: "Tempat",
        icon: MapPin,
      });
    }
    if (hasAdminPermission(data.currentUser, "menu")) {
      items.push({
        id: "menu",
        label: "Menu & Poster",
        short: "Menu",
        icon: BookOpen,
      });
    }
    if (hasAdminPermission(data.currentUser, "backup")) {
      items.push({
        id: "backup",
        label: "Backup & Atur",
        short: "Backup",
        icon: DatabaseBackup,
      });
    }
    if (isMasterAdmin(data.currentUser)) {
      items.push({
        id: "access",
        label: "Master Akses",
        short: "Akses",
        icon: ShieldCheck,
      });
    }

    return items;
  }, [data.currentUser, pendingCount]);

  const [tab, setTab] = useState<AdminTab>(
    () => navItems[0]?.id ?? "reservations"
  );

  // If permissions were updated live and current tab is no longer allowed, switch cleanly
  useEffect(() => {
    if (navItems.length > 0 && !navItems.some((item) => item.id === tab)) {
      setTab(navItems[0].id);
    }
  }, [navItems, tab]);

  const refresh = useCallback(
    async (silent = false) => {
      if (!silent) setRefreshing(true);
      try {
        const res = await fetch("/api/admin/overview", { cache: "no-store" });
        if (res.status === 401) {
          router.refresh();
          return;
        }
        if (!res.ok) return;
        const next = (await res.json()) as AdminOverviewData;
        setData(next);
        setNowMs(Date.now());
      } catch {
        // Keep current view on transient network glitch
      } finally {
        if (!silent) setRefreshing(false);
      }
    },
    [router]
  );

  // Tick every 1s so expired locks vanish and countdowns stay exact
  useEffect(() => {
    const tick = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);

  // Real-time auto-poll every 10s while admin tab is visible
  useEffect(() => {
    const poll = setInterval(() => {
      if (document.visibilityState === "visible") {
        void refresh(true);
      }
    }, 10000);
    return () => clearInterval(poll);
  }, [refresh]);

  const liveActiveLocks = useMemo(
    () =>
      data.activeLocks.filter((l) => new Date(l.expiresAt).getTime() > nowMs),
    [data.activeLocks, nowMs]
  );

  const liveLockedSeatsTotal = useMemo(
    () => liveActiveLocks.reduce((sum, l) => sum + l.seatCount, 0),
    [liveActiveLocks]
  );

  const locationNameMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const loc of data.locations) m.set(loc.id, loc.name);
    return m;
  }, [data.locations]);

  const handleLogout = async () => {
    await fetch("/api/admin/logout", { method: "POST" });
    router.refresh();
  };

  const formatRemaining = (expiresAt: string) => {
    const sec = Math.max(
      0,
      Math.floor((new Date(expiresAt).getTime() - nowMs) / 1000)
    );
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  return (
    <div className="min-h-dvh bg-[#faf8f4] flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 bg-[#0f4c3a] text-white shrink-0 sticky top-0 h-dvh no-print">
        <div className="p-5 border-b border-white/10">
          <p className="text-[10px] uppercase tracking-[0.2em] text-[#f3cf92] font-bold">
            {data.currentUser.role === "master"
              ? "Master Admin"
              : "Panel Admin"}
          </p>
          <h1 className="font-serif text-xl font-bold mt-0.5 truncate">
            {data.settings.restaurantName}
          </h1>
          <p className="text-[11px] text-[#e1ece7] mt-1 truncate">
            {data.currentUser.fullName}{" "}
            <span className="text-[#b8d2c7] font-mono">
              (@{data.currentUser.username})
            </span>
          </p>
          <p className="text-[11px] text-[#c7dcd3] mt-1 inline-flex items-center gap-1">
            <span
              className={`h-2 w-2 rounded-full ${
                data.operational.isOpen ? "bg-emerald-400" : "bg-rose-400"
              }`}
            />
            {data.operational.isOpen ? "Buka" : "Tutup"} ·{" "}
            {data.operational.currentTimeWib} WIB
          </p>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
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
          <button
            type="button"
            onClick={() => setShowLocksModal(true)}
            className="w-full rounded-xl bg-white/10 hover:bg-white/15 px-3 py-2 text-[11px] flex items-center justify-between gap-2 text-[#e1ece7] text-left transition"
          >
            <span className="inline-flex items-center gap-2">
              <Lock className="h-3.5 w-3.5 text-[#f3cf92]" />
              <span>
                <strong>{liveLockedSeatsTotal}</strong> kursi dikunci
              </span>
            </span>
            <span className="text-[10px] text-[#f3cf92]">
              {liveActiveLocks.length} sesi
            </span>
          </button>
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
            {data.settings.restaurantName} ·{" "}
            {data.currentUser.role === "master" ? "Master" : "Admin"}
          </h1>
          <button
            type="button"
            onClick={() => setShowLocksModal(true)}
            className="text-[10px] text-[#c7dcd3] underline-offset-2 hover:underline"
          >
            @{data.currentUser.username} · {liveLockedSeatsTotal} kursi dikunci (
            {liveActiveLocks.length} sesi)
          </button>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void refresh(false)}
            className="h-8 w-8 rounded-lg bg-white/15 flex items-center justify-center"
            aria-label="Muat ulang"
          >
            <RefreshCw
              className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
            />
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
            <p className="font-bold">⚠️ Penyimpanan Permanen Belum Lengkap</p>
            <p>
              {data.storageMode.database !== "neon-postgres"
                ? "Database Neon Postgres belum terhubung (DATABASE_URL kosong). Di Vercel, pesanan baru tidak akan sinkron antar-halaman/admin sampai Neon Postgres dihubungkan di tab Storage lalu di-Redeploy. "
                : ""}
              {data.storageMode.uploads !== "vercel-blob"
                ? `Vercel Blob belum terhubung (BLOB_READ_WRITE_TOKEN / BLOB_STORE_ID kosong), sehingga gambar bukti transfer disimpan sementara.${
                    data.storageMode.blobEnvKeys?.length
                      ? ` [Key BLOB terdeteksi: ${data.storageMode.blobEnvKeys.join(", ")}]`
                      : ""
                  }`
                : ""}
            </p>
          </div>
        ) : null}

        <div className="hidden lg:flex items-center justify-between mb-3 no-print">
          <span className="text-[11px] text-[#7a8680] inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
            Sinkron otomatis setiap 10 detik
          </span>
          <button
            type="button"
            onClick={() => void refresh(false)}
            className="h-8 px-3 rounded-lg bg-white border border-[#e6dfd3] text-xs font-semibold text-[#5c6b64] hover:text-[#0f4c3a] inline-flex items-center gap-1.5"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
            />
            Segarkan Data
          </button>
        </div>

        {navItems.length === 0 ? (
          <div className="bg-white border border-[#e6dfd3] rounded-2xl p-8 text-center text-sm text-[#5c6b64]">
            Akun Anda belum memiliki hak akses menu apa pun. Silakan hubungi{" "}
            <strong>Master Admin</strong>.
          </div>
        ) : null}

        {tab === "dashboard" ? (
          <OverviewDashboardTab
            data={data}
            liveActiveLocks={liveActiveLocks}
            liveLockedSeatsTotal={liveLockedSeatsTotal}
            onNavigate={setTab}
            onOpenLocksModal={() => setShowLocksModal(true)}
          />
        ) : null}

        {tab === "reservations" &&
        hasAdminPermission(data.currentUser, "reservations") ? (
          <ReservationsTab
            reservations={data.reservations}
            locations={data.locations}
            bankAccounts={data.bankAccounts}
            menuItems={data.menuItems}
            todayWib={data.todayWib}
            restaurantName={data.settings.restaurantName}
            onRefresh={() => refresh(false)}
          />
        ) : null}

        {tab === "kitchen" && hasAdminPermission(data.currentUser, "kitchen") ? (
          <KitchenSummaryTab
            reservations={data.reservations}
            todayWib={data.todayWib}
            tomorrowWib={data.tomorrowWib}
          />
        ) : null}

        {tab === "locations" &&
        hasAdminPermission(data.currentUser, "locations") ? (
          <LocationsTab
            locations={data.locations}
            onRefresh={() => refresh(false)}
          />
        ) : null}

        {tab === "menu" && hasAdminPermission(data.currentUser, "menu") ? (
          <MenuPromoTab
            menuItems={data.menuItems}
            promoAssets={data.promoAssets}
            onRefresh={() => refresh(false)}
          />
        ) : null}

        {tab === "backup" && hasAdminPermission(data.currentUser, "backup") ? (
          <BackupSettingsTab
            settings={data.settings}
            operational={data.operational}
            storageMode={data.storageMode}
            bankAccounts={data.bankAccounts}
            backupLogs={data.backupLogs}
            onRefresh={() => refresh(false)}
          />
        ) : null}

        {tab === "access" && isMasterAdmin(data.currentUser) ? (
          <MasterAccessTab
            currentUser={data.currentUser}
            adminUsers={data.adminUsers}
            onRefresh={() => refresh(false)}
          />
        ) : null}

        <SiteFooter restaurantName={data.settings.restaurantName} />
      </main>

      {/* Modal Detail Kursi Sedang Dikunci */}
      {showLocksModal ? (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 no-print">
          <div className="bg-white rounded-3xl max-w-md w-full max-h-[85dvh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#e6dfd3]">
              <div>
                <h3 className="font-bold text-base text-[#1a2420]">
                  Kursi Sedang Dikunci (Real-Time)
                </h3>
                <p className="text-xs text-[#5c6b64]">
                  Total {liveLockedSeatsTotal} kursi dari{" "}
                  {liveActiveLocks.length} sesi aktif
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowLocksModal(false)}
                className="h-8 w-8 rounded-full bg-[#f4f1eb] flex items-center justify-center"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-4 space-y-2.5">
              {liveActiveLocks.length === 0 ? (
                <p className="text-xs text-center text-[#5c6b64] py-8">
                  Saat ini tidak ada kursi yang sedang dikunci pelanggan.
                </p>
              ) : (
                liveActiveLocks.map((lock) => (
                  <div
                    key={lock.id}
                    className="rounded-2xl bg-[#faf8f4] border border-[#e6dfd3] p-3.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-[#1a2420] truncate">
                        {lock.customerName} ({lock.customerPhone})
                      </p>
                      <p className="text-[#5c6b64] mt-0.5">
                        {locationNameMap.get(lock.locationId) ?? lock.locationId}{" "}
                        · <strong>{lock.seatCount} kursi</strong>
                      </p>
                      <p className="text-[11px] text-[#7a8680]">
                        {formatTanggalId(lock.reservationDate)}
                      </p>
                    </div>
                    <span className="rounded-full bg-[#0f4c3a] text-[#f3cf92] px-2.5 py-1 font-mono font-bold shrink-0">
                      {formatRemaining(lock.expiresAt)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      ) : null}

      {/* Mobile Bottom Nav */}
      {navItems.length > 0 ? (
        <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-[#e6dfd3] pb-safe no-print">
          <div className="flex overflow-x-auto no-scrollbar px-1 pt-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`relative flex-1 min-w-[60px] flex flex-col items-center justify-center py-1.5 text-[10px] font-semibold ${
                    active ? "text-[#0f4c3a]" : "text-[#7a8680]"
                  }`}
                >
                  <Icon className="h-5 w-5 mb-0.5" />
                  <span className="truncate">{item.short}</span>
                  {item.badge ? (
                    <span className="absolute top-0.5 right-2 h-4 min-w-4 px-1 rounded-full bg-amber-500 text-white text-[9px] font-bold flex items-center justify-center">
                      {item.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </nav>
      ) : null}
    </div>
  );
}
