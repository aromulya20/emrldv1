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
    <div className="min-h-dvh bg-ambient-canvas flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-68 bg-emerald-mesh text-white shrink-0 sticky top-0 h-dvh shadow-[6px_0_30px_-18px_rgba(7,45,34,0.5)] border-r border-white/10 no-print">
        <div className="p-5 border-b border-white/10">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#f3cf92]/15 border border-[#f3cf92]/30 px-2.5 py-0.5 text-[10px] uppercase tracking-[0.18em] text-[#f3cf92] font-bold">
            {data.currentUser.role === "master"
              ? "Master Admin"
              : "Panel Admin"}
          </div>
          <h1 className="font-serif text-[22px] font-bold mt-2 truncate tracking-tight">
            {data.settings.restaurantName}
          </h1>
          <div className="mt-3 flex items-center gap-2.5 rounded-2xl bg-white/8 border border-white/10 px-3 py-2">
            <div className="h-8 w-8 rounded-xl bg-[#f3cf92]/20 text-[#f3cf92] font-bold text-xs flex items-center justify-center shrink-0 uppercase">
              {(data.currentUser.fullName || data.currentUser.username).slice(0, 2)}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white truncate">
                {data.currentUser.fullName}
              </p>
              <p className="text-[10px] text-[#c2d8cf] font-mono truncate">
                @{data.currentUser.username}
              </p>
            </div>
          </div>
          <p className="text-[11px] text-[#c7dcd3] mt-3 inline-flex items-center gap-1.5">
            <span
              className={`h-2 w-2 rounded-full ${
                data.operational.isOpen
                  ? "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.75)]"
                  : "bg-rose-400"
              }`}
            />
            {data.operational.isOpen ? "Reservasi Buka" : "Reservasi Tutup"} ·{" "}
            {data.operational.currentTimeWib} WIB
          </p>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto no-scrollbar">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl text-sm font-medium transition-all ${
                  active
                    ? "bg-white text-[#0e4a38] font-semibold shadow-[0_8px_20px_-10px_rgba(0,0,0,0.4)]"
                    : "text-[#d5e5de] hover:bg-white/10 hover:text-white"
                }`}
              >
                <span className="inline-flex items-center gap-2.5">
                  <span
                    className={`h-7 w-7 rounded-xl flex items-center justify-center transition ${
                      active
                        ? "bg-[#eaf3ee] text-[#0e4a38]"
                        : "bg-white/8 text-[#cfe2da]"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  {item.label}
                </span>
                {item.badge ? (
                  <span className="h-5 min-w-5 px-1.5 rounded-full bg-amber-500 text-white text-[11px] font-bold flex items-center justify-center shadow-xs">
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
            className="w-full rounded-2xl bg-white/10 hover:bg-white/15 border border-white/10 px-3.5 py-2.5 text-[11px] flex items-center justify-between gap-2 text-[#e1ece7] text-left transition"
          >
            <span className="inline-flex items-center gap-2">
              <Lock className="h-3.5 w-3.5 text-[#f3cf92]" />
              <span>
                <strong className="text-white">{liveLockedSeatsTotal}</strong>{" "}
                kursi dikunci
              </span>
            </span>
            <span className="text-[10px] font-semibold text-[#f3cf92]">
              {liveActiveLocks.length} sesi
            </span>
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full h-9.5 rounded-xl bg-white/8 hover:bg-rose-500/20 border border-white/10 hover:border-rose-300/30 text-xs font-semibold flex items-center justify-center gap-1.5 transition"
          >
            <LogOut className="h-3.5 w-3.5" />
            Keluar
          </button>
        </div>
      </aside>

      {/* Mobile Top Bar */}
      <header className="lg:hidden sticky top-0 z-30 bg-emerald-mesh text-white px-4 h-15 flex items-center justify-between shadow-md no-print">
        <div className="min-w-0">
          <h1 className="font-serif text-[17px] font-bold truncate tracking-tight leading-tight">
            {data.settings.restaurantName} ·{" "}
            <span className="text-[#f3cf92]">
              {data.currentUser.role === "master" ? "Master" : "Admin"}
            </span>
          </h1>
          <button
            type="button"
            onClick={() => setShowLocksModal(true)}
            className="text-[10px] text-[#cfe1d9] underline-offset-2 hover:underline inline-flex items-center gap-1"
          >
            <Lock className="h-2.5 w-2.5 text-[#f3cf92]" />
            @{data.currentUser.username} · {liveLockedSeatsTotal} kursi dikunci (
            {liveActiveLocks.length} sesi)
          </button>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void refresh(false)}
            className="h-9 w-9 rounded-xl bg-white/12 hover:bg-white/20 border border-white/10 flex items-center justify-center transition"
            aria-label="Muat ulang"
          >
            <RefreshCw
              className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
            />
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="h-9 w-9 rounded-xl bg-white/12 hover:bg-rose-500/25 border border-white/10 flex items-center justify-center transition"
            aria-label="Keluar"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 p-4 sm:p-6 lg:p-7 pb-24 lg:pb-10 max-w-6xl w-full mx-auto">
        {data.storageMode.database !== "neon-postgres" ||
        data.storageMode.uploads !== "vercel-blob" ? (
          <div className="mb-4 rounded-2xl border border-amber-300/80 bg-amber-50/95 p-4 text-xs text-amber-900 space-y-1 shadow-xs no-print">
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

        <div className="hidden lg:flex items-center justify-between mb-4 px-1 no-print">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/85 border border-[#e3dcd0] px-3 py-1 text-[11px] font-medium text-[#586760] shadow-xs">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              Sinkron otomatis tiap 10 detik
            </span>
          </div>
          <button
            type="button"
            onClick={() => void refresh(false)}
            className="h-8.5 px-3.5 rounded-full bg-white border border-[#e2dbd0] text-xs font-semibold text-[#475650] hover:text-[#0e4a38] hover:border-[#0e4a38]/40 shadow-xs inline-flex items-center gap-1.5 transition active:scale-95"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
            />
            Segarkan Data
          </button>
        </div>

        <div key={tab} className="admin-content-stage animate-fade-up">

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
        </div>

        <SiteFooter restaurantName={data.settings.restaurantName} />
      </main>

      {/* Modal Detail Kursi Sedang Dikunci */}
      {showLocksModal ? (
        <div className="fixed inset-0 z-50 bg-[#061c15]/60 backdrop-blur-sm flex items-center justify-center p-4 no-print">
          <div className="surface-card rounded-[28px] max-w-md w-full max-h-[85dvh] overflow-y-auto shadow-2xl animate-scale-in">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#e6dfd3]">
              <div>
                <h3 className="font-bold text-base text-[#17211d]">
                  Kursi Sedang Dikunci (Real-Time)
                </h3>
                <p className="text-xs text-[#586760]">
                  Total {liveLockedSeatsTotal} kursi dari{" "}
                  {liveActiveLocks.length} sesi aktif
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowLocksModal(false)}
                className="h-8.5 w-8.5 rounded-full bg-[#f1ede5] hover:bg-[#e5dfd3] flex items-center justify-center transition"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-4 space-y-2.5">
              {liveActiveLocks.length === 0 ? (
                <p className="text-xs text-center text-[#586760] py-8">
                  Saat ini tidak ada kursi yang sedang dikunci pelanggan.
                </p>
              ) : (
                liveActiveLocks.map((lock) => (
                  <div
                    key={lock.id}
                    className="rounded-2xl bg-[#f8f6f1] border border-[#e6dfd3] p-3.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-[#17211d] truncate">
                        {lock.customerName} ({lock.customerPhone})
                      </p>
                      <p className="text-[#586760] mt-0.5">
                        {locationNameMap.get(lock.locationId) ?? lock.locationId}{" "}
                        · <strong>{lock.seatCount} kursi</strong>
                      </p>
                      <p className="text-[11px] text-[#73827b]">
                        {formatTanggalId(lock.reservationDate)}
                      </p>
                    </div>
                    <span className="rounded-full bg-[#0e4a38] text-[#f3cf92] px-2.5 py-1 font-mono font-bold shrink-0">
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
        <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 glass-bar border-t border-[#e4ddd0]/90 shadow-[0_-10px_28px_-14px_rgba(11,63,48,0.2)] pb-safe no-print">
          <div className="flex overflow-x-auto no-scrollbar px-1.5 pt-1.5 gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`relative flex-1 min-w-[62px] flex flex-col items-center justify-center py-1.5 px-1 rounded-xl text-[10px] font-semibold transition ${
                    active
                      ? "bg-[#eaf3ee] text-[#0e4a38]"
                      : "text-[#6f7d77] hover:bg-[#f4f1eb]"
                  }`}
                >
                  <Icon className="h-4.5 w-4.5 mb-0.5" />
                  <span className="truncate">{item.short}</span>
                  {item.badge ? (
                    <span className="absolute top-0.5 right-1.5 h-4 min-w-4 px-1 rounded-full bg-amber-500 text-white text-[9px] font-bold flex items-center justify-center shadow-xs">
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
