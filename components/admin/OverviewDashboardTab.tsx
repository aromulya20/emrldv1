"use client";

import { useMemo } from "react";
import {
  ArrowRight,
  Calendar,
  ChefHat,
  ClipboardCheck,
  Clock,
  Coffee,
  DatabaseBackup,
  FileSpreadsheet,
  Lock,
  MapPin,
  Sparkles,
  TrendingUp,
  Users,
  Utensils,
} from "lucide-react";
import { formatRupiah, getStatusLabel } from "@/lib/format";
import { hasAdminPermission, isMasterAdmin } from "@/lib/permissions";
import {
  addDaysToDateStr,
  formatDateTimeWib,
  formatTanggalId,
  formatTanggalPendek,
} from "@/lib/time";
import type { SeatLock } from "@/lib/types";
import type { AdminOverviewData } from "./types";

type AdminTab =
  | "dashboard"
  | "reservations"
  | "kitchen"
  | "locations"
  | "menu"
  | "backup"
  | "access";

interface OverviewDashboardTabProps {
  data: AdminOverviewData;
  liveActiveLocks: SeatLock[];
  liveLockedSeatsTotal: number;
  onNavigate: (tab: AdminTab) => void;
  onOpenLocksModal: () => void;
}

export default function OverviewDashboardTab({
  data,
  liveActiveLocks,
  liveLockedSeatsTotal,
  onNavigate,
  onOpenLocksModal,
}: OverviewDashboardTabProps) {
  const {
    currentUser,
    settings,
    operational,
    todayWib,
    tomorrowWib,
    locations,
    reservations,
    backupLogs,
    storageMode,
  } = data;

  const activeLocations = useMemo(
    () => locations.filter((l) => l.isActive),
    [locations]
  );

  const totalCapacity = useMemo(
    () => activeLocations.reduce((s, l) => s + l.totalSeats, 0),
    [activeLocations]
  );

  const kpi = useMemo(() => {
    const pendingList = reservations.filter((r) => r.status === "pending");
    const confirmedList = reservations.filter((r) => r.status === "confirmed");
    const activeList = reservations.filter((r) => r.status !== "cancelled");

    const pendingDp = pendingList.reduce((s, r) => s + r.dpAmount, 0);
    const confirmedDp = confirmedList.reduce((s, r) => s + r.dpAmount, 0);
    const totalEstimated = activeList.reduce((s, r) => s + r.subtotal, 0);

    const todaySeats = activeList
      .filter((r) => r.reservationDate === todayWib)
      .reduce((s, r) => s + r.seatCount, 0);
    const tomorrowSeats = activeList
      .filter((r) => r.reservationDate === tomorrowWib)
      .reduce((s, r) => s + r.seatCount, 0);

    const todayCount = activeList.filter(
      (r) => r.reservationDate === todayWib
    ).length;
    const tomorrowCount = activeList.filter(
      (r) => r.reservationDate === tomorrowWib
    ).length;

    return {
      totalReservations: reservations.length,
      pendingCount: pendingList.length,
      pendingDp,
      confirmedCount: confirmedList.length,
      confirmedDp,
      totalEstimated,
      todaySeats,
      tomorrowSeats,
      todayCount,
      tomorrowCount,
    };
  }, [reservations, todayWib, tomorrowWib]);

  // 7-day forward booking chart (pure SVG/HTML, ultra lightweight)
  const sevenDaySeries = useMemo(() => {
    const out: {
      date: string;
      weekday: string;
      day: string;
      seats: number;
      locked: number;
      orders: number;
    }[] = [];

    for (let i = 0; i < 7; i++) {
      const dateStr = addDaysToDateStr(todayWib, i);
      const { weekday, day } = formatTanggalPendek(dateStr);
      const dayOrders = reservations.filter(
        (r) => r.reservationDate === dateStr && r.status !== "cancelled"
      );
      const seats = dayOrders.reduce((s, r) => s + r.seatCount, 0);
      const locked = liveActiveLocks
        .filter((l) => l.reservationDate === dateStr)
        .reduce((s, l) => s + l.seatCount, 0);

      out.push({
        date: dateStr,
        weekday: i === 0 ? "Hari Ini" : weekday,
        day,
        seats,
        locked,
        orders: dayOrders.length,
      });
    }
    return out;
  }, [todayWib, reservations, liveActiveLocks]);

  const chartMax = useMemo(() => {
    const maxSeats = Math.max(
      totalCapacity,
      ...sevenDaySeries.map((d) => d.seats + d.locked),
      10
    );
    return maxSeats;
  }, [totalCapacity, sevenDaySeries]);

  // Today's occupancy per location
  const locationStatsToday = useMemo(() => {
    return activeLocations.map((loc) => {
      const reserved = reservations
        .filter(
          (r) =>
            r.reservationDate === todayWib &&
            r.locationId === loc.id &&
            r.status !== "cancelled"
        )
        .reduce((s, r) => s + r.seatCount, 0);
      const locked = liveActiveLocks
        .filter(
          (l) => l.reservationDate === todayWib && l.locationId === loc.id
        )
        .reduce((s, l) => s + l.seatCount, 0);
      const available = Math.max(0, loc.totalSeats - reserved - locked);
      const pct = Math.min(
        100,
        Math.round(((reserved + locked) / Math.max(1, loc.totalSeats)) * 100)
      );
      return { ...loc, reserved, locked, available, pct };
    });
  }, [activeLocations, reservations, todayWib, liveActiveLocks]);

  // Top pre-ordered menu items (separated Makanan & Minuman)
  const topMenu = useMemo(() => {
    const foodMap = new Map<string, number>();
    const drinkMap = new Map<string, number>();

    for (const r of reservations) {
      if (r.status === "cancelled") continue;
      for (const item of r.items) {
        if (item.category === "makanan") {
          foodMap.set(item.name, (foodMap.get(item.name) ?? 0) + item.quantity);
        } else {
          drinkMap.set(
            item.name,
            (drinkMap.get(item.name) ?? 0) + item.quantity
          );
        }
      }
    }

    return {
      makanan: Array.from(foodMap.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4),
      minuman: Array.from(drinkMap.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4),
    };
  }, [reservations]);

  const latestReservations = useMemo(
    () => reservations.slice(0, 5),
    [reservations]
  );

  const lastBackup = backupLogs[0] ?? null;

  return (
    <div className="space-y-5">
      {/* Hero Greeting Card */}
      <section className="rounded-3xl bg-[#0f4c3a] text-white p-5 sm:p-6 shadow-sm relative overflow-hidden">
        <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-[#c48f45]/20 blur-2xl pointer-events-none" />
        <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold">
                <span
                  className={`h-2 w-2 rounded-full ${
                    operational.isOpen ? "bg-emerald-400" : "bg-rose-400"
                  }`}
                />
                {operational.isOpen ? "Reservasi Dibuka" : "Reservasi Tutup"} ·{" "}
                {operational.currentTimeWib} WIB
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#c48f45]/25 border border-[#f3cf92]/40 px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#f3cf92]">
                <Sparkles className="h-3 w-3" />
                {currentUser.role === "master"
                  ? "Master Admin"
                  : "Admin Operasional"}
              </span>
            </div>

            <h2 className="font-serif text-2xl sm:text-3xl font-bold leading-tight">
              Halo, {currentUser.fullName}
            </h2>
            <p className="text-xs sm:text-sm text-[#d6e7df]">
              Ringkasan performa reservasi <strong>{settings.restaurantName}</strong>{" "}
              — {formatTanggalId(todayWib)}.
            </p>
          </div>

          <div className="flex flex-wrap gap-2 shrink-0">
            {hasAdminPermission(currentUser, "reservations") ? (
              <button
                type="button"
                onClick={() => onNavigate("reservations")}
                className="h-10 px-4 rounded-xl bg-[#f3cf92] hover:bg-[#e8be74] text-[#093226] text-xs font-bold inline-flex items-center gap-1.5 transition"
              >
                <ClipboardCheck className="h-4 w-4" />
                Validasi Pesanan
                {kpi.pendingCount > 0 ? (
                  <span className="ml-0.5 h-5 min-w-5 px-1.5 rounded-full bg-[#093226] text-[#f3cf92] text-[10px] font-bold flex items-center justify-center">
                    {kpi.pendingCount}
                  </span>
                ) : null}
              </button>
            ) : null}

            {hasAdminPermission(currentUser, "backup") ? (
              <a
                href="/api/admin/backup/excel"
                className="h-10 px-3.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition"
              >
                <FileSpreadsheet className="h-4 w-4" />
                Export Excel
              </a>
            ) : null}
          </div>
        </div>
      </section>

      {/* Executive KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white border border-amber-200 rounded-2xl p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold text-amber-800">
              Menunggu Validasi
            </p>
            <Clock className="h-4 w-4 text-amber-600" />
          </div>
          <p className="text-2xl font-bold text-amber-700 mt-1.5">
            {kpi.pendingCount}
          </p>
          <p className="text-[11px] text-[#7a8680] mt-0.5 truncate">
            DP pending: {formatRupiah(kpi.pendingDp)}
          </p>
        </div>

        <div className="bg-white border border-[#cfe0d8] rounded-2xl p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold text-[#0f4c3a]">
              Terkonfirmasi
            </p>
            <TrendingUp className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-bold text-[#0f4c3a] mt-1.5">
            {kpi.confirmedCount}
          </p>
          <p className="text-[11px] text-[#5c6b64] mt-0.5 truncate">
            DP masuk: {formatRupiah(kpi.confirmedDp)}
          </p>
        </div>

        <div className="bg-white border border-[#e6dfd3] rounded-2xl p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold text-[#5c6b64]">
              Kursi Terpesan
            </p>
            <Users className="h-4 w-4 text-[#0f4c3a]" />
          </div>
          <p className="text-2xl font-bold text-[#1a2420] mt-1.5">
            {kpi.todaySeats}
            <span className="text-xs font-medium text-[#7a8680]">
              {" "}
              / {totalCapacity}
            </span>
          </p>
          <p className="text-[11px] text-[#5c6b64] mt-0.5">
            Hari ini ({kpi.todayCount}) · Besok: {kpi.tomorrowSeats} kursi
          </p>
        </div>

        <div className="bg-white border border-[#efe2cc] rounded-2xl p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold text-[#8a5e1e]">
              Estimasi Pre-Order
            </p>
            <Utensils className="h-4 w-4 text-[#c48f45]" />
          </div>
          <p className="text-lg sm:text-xl font-bold text-[#8a5e1e] mt-2 truncate">
            {formatRupiah(kpi.totalEstimated)}
          </p>
          <p className="text-[11px] text-[#7a6342] mt-0.5">
            Dari {kpi.totalReservations} total reservasi
          </p>
        </div>
      </div>

      {/* Middle Grid: 7-Day Chart + Today Occupancy */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        {/* 7-Day Booking Chart */}
        <section className="lg:col-span-3 bg-white border border-[#e6dfd3] rounded-2xl p-5 space-y-4 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#1a2420] inline-flex items-center gap-1.5">
                <Calendar className="h-4 w-4 text-[#0f4c3a]" />
                Tren Kursi 7 Hari Ke Depan
              </h3>
              <p className="text-[11px] text-[#5c6b64]">
                Kapasitas harian total: <strong>{totalCapacity} kursi</strong>
              </p>
            </div>
            <div className="flex items-center gap-3 text-[10px] font-semibold text-[#5c6b64]">
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-xs bg-[#0f4c3a]" />
                Terpesan
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-xs bg-[#c48f45]" />
                Di-lock
              </span>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-2 items-end h-44 pt-4">
            {sevenDaySeries.map((day) => {
              const reservedPct = Math.round((day.seats / chartMax) * 100);
              const lockedPct = Math.round((day.locked / chartMax) * 100);
              const totalUsed = day.seats + day.locked;

              return (
                <div
                  key={day.date}
                  className="flex flex-col items-center h-full justify-end group"
                  title={`${formatTanggalId(day.date)}: ${day.seats} terpesan, ${day.locked} di-lock (${day.orders} reservasi)`}
                >
                  <span className="text-[10px] font-bold text-[#0f4c3a] mb-1">
                    {totalUsed}
                  </span>
                  <div className="w-full max-w-10 h-28 bg-[#f4f1eb] rounded-t-lg overflow-hidden flex flex-col justify-end">
                    {day.locked > 0 ? (
                      <div
                        className="w-full bg-[#c48f45] transition-all"
                        style={{ height: `${Math.max(lockedPct, 6)}%` }}
                      />
                    ) : null}
                    {day.seats > 0 ? (
                      <div
                        className="w-full bg-[#0f4c3a] group-hover:bg-[#0a3629] transition-all"
                        style={{ height: `${Math.max(reservedPct, 6)}%` }}
                      />
                    ) : null}
                  </div>
                  <span className="text-[10px] font-semibold text-[#1a2420] mt-1.5 leading-none">
                    {day.day}
                  </span>
                  <span className="text-[9px] text-[#7a8680] mt-0.5 truncate max-w-full">
                    {day.weekday}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Occupancy per Area Today */}
        <section className="lg:col-span-2 bg-white border border-[#e6dfd3] rounded-2xl p-5 space-y-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#1a2420] inline-flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-[#0f4c3a]" />
                Okupansi Area Hari Ini
              </h3>
              <p className="text-[11px] text-[#5c6b64]">
                Termasuk kursi terpesan &amp; dikunci
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenLocksModal}
              className="rounded-full bg-[#fbf6ee] border border-[#e7d6b8] px-2.5 py-1 text-[10px] font-bold text-[#8a5e1e] inline-flex items-center gap-1"
            >
              <Lock className="h-3 w-3" />
              {liveLockedSeatsTotal} lock
            </button>
          </div>

          <div className="space-y-3">
            {locationStatsToday.length === 0 ? (
              <p className="text-xs text-[#7a8680] py-4 text-center">
                Belum ada area aktif.
              </p>
            ) : (
              locationStatsToday.map((loc) => (
                <div key={loc.id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className="font-semibold text-[#1a2420] truncate">
                      {loc.name}
                    </span>
                    <span className="text-[11px] font-bold text-[#0f4c3a] shrink-0">
                      {loc.reserved + loc.locked} / {loc.totalSeats} kursi
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-[#f0ebe2] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        loc.pct >= 85
                          ? "bg-rose-500"
                          : loc.pct >= 50
                            ? "bg-[#c48f45]"
                            : "bg-[#0f4c3a]"
                      }`}
                      style={{ width: `${loc.pct}%` }}
                    />
                  </div>
                  <p className="text-[10px] text-[#7a8680]">
                    Sisa {loc.available} kursi
                    {loc.locked > 0 ? ` · ${loc.locked} sedang di-lock` : ""}
                  </p>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Bottom Grid: Latest Reservations + Top Menu & System Status */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        {/* Latest Reservations */}
        <section className="lg:col-span-3 bg-white border border-[#e6dfd3] rounded-2xl p-5 space-y-3 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#1a2420]">
              Pesanan Masuk Terbaru
            </h3>
            {hasAdminPermission(currentUser, "reservations") ? (
              <button
                type="button"
                onClick={() => onNavigate("reservations")}
                className="text-xs font-semibold text-[#0f4c3a] inline-flex items-center gap-1 hover:underline"
              >
                Lihat Semua <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>

          {latestReservations.length === 0 ? (
            <p className="text-xs text-[#7a8680] text-center py-6">
              Belum ada reservasi masuk.
            </p>
          ) : (
            <div className="divide-y divide-[#f0ebe2]">
              {latestReservations.map((res) => {
                const badgeClass =
                  res.status === "confirmed"
                    ? "bg-emerald-100 text-emerald-800"
                    : res.status === "cancelled"
                      ? "bg-rose-100 text-rose-800"
                      : "bg-amber-100 text-amber-800";

                return (
                  <div
                    key={res.id}
                    className="py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-[#1a2420] truncate">
                          {res.customerName}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${badgeClass}`}
                        >
                          {getStatusLabel(res.status)}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#5c6b64] truncate mt-0.5">
                        {res.code} · {res.locationName} ({res.seatCount} kursi) ·{" "}
                        {res.reservationDate}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-bold text-[#0f4c3a]">
                        {formatRupiah(res.dpAmount)}
                      </p>
                      <p className="text-[10px] text-[#7a8680]">DP</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Top Menu + Quick System Status */}
        <div className="lg:col-span-2 space-y-4">
          <section className="bg-white border border-[#e6dfd3] rounded-2xl p-5 space-y-3 shadow-xs">
            <h3 className="text-sm font-bold text-[#1a2420]">
              Menu Pre-Order Terpopuler
            </h3>
            <div className="space-y-2.5 text-xs">
              <div>
                <p className="text-[10px] font-bold uppercase text-[#8a5e1e] inline-flex items-center gap-1 mb-1">
                  <Utensils className="h-3 w-3" /> Makanan
                </p>
                {topMenu.makanan.length === 0 ? (
                  <p className="text-[11px] text-[#7a8680]">Belum ada data.</p>
                ) : (
                  topMenu.makanan.map(([name, qty]) => (
                    <div
                      key={name}
                      className="flex justify-between gap-2 py-0.5"
                    >
                      <span className="text-[#1a2420] truncate">{name}</span>
                      <span className="font-bold text-[#8a5e1e] shrink-0">
                        {qty}×
                      </span>
                    </div>
                  ))
                )}
              </div>

              <div className="pt-2 border-t border-[#f0ebe2]">
                <p className="text-[10px] font-bold uppercase text-[#0f4c3a] inline-flex items-center gap-1 mb-1">
                  <Coffee className="h-3 w-3" /> Minuman
                </p>
                {topMenu.minuman.length === 0 ? (
                  <p className="text-[11px] text-[#7a8680]">Belum ada data.</p>
                ) : (
                  topMenu.minuman.map(([name, qty]) => (
                    <div
                      key={name}
                      className="flex justify-between gap-2 py-0.5"
                    >
                      <span className="text-[#1a2420] truncate">{name}</span>
                      <span className="font-bold text-[#0f4c3a] shrink-0">
                        {qty}×
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </section>

          <section className="bg-[#f4f7f5] border border-[#dce6e0] rounded-2xl p-4 space-y-2 text-xs">
            <p className="font-bold text-[#0f4c3a] inline-flex items-center gap-1.5">
              <DatabaseBackup className="h-4 w-4" />
              Status Sistem &amp; Backup
            </p>
            <div className="flex justify-between">
              <span className="text-[#5c6b64]">Database</span>
              <span className="font-semibold text-[#1a2420]">
                {storageMode.database === "neon-postgres"
                  ? "Neon Postgres"
                  : "Local JSON"}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#5c6b64]">Media Upload</span>
              <span className="font-semibold text-[#1a2420]">
                {storageMode.uploads === "vercel-blob"
                  ? "Vercel Blob"
                  : "Local Disk"}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#5c6b64]">Backup Otomatis</span>
              <span className="font-semibold text-[#8a5e1e]">
                12:00 &amp; 22:00 WIB
              </span>
            </div>
            {lastBackup ? (
              <p className="text-[10px] text-[#5c6b64] pt-1 border-t border-[#dce6e0]">
                Terakhir: <strong>{lastBackup.status.toUpperCase()}</strong> ·{" "}
                {formatDateTimeWib(lastBackup.createdAt)}
              </p>
            ) : null}
          </section>
        </div>
      </div>

      {/* Quick Shortcut Grid (RBAC-aware) */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {hasAdminPermission(currentUser, "kitchen") ? (
          <button
            type="button"
            onClick={() => onNavigate("kitchen")}
            className="bg-white border border-[#e6dfd3] hover:border-[#0f4c3a] rounded-2xl p-3.5 text-left transition flex items-center gap-3"
          >
            <div className="h-9 w-9 rounded-xl bg-[#fbf6ee] text-[#8a5e1e] flex items-center justify-center shrink-0">
              <ChefHat className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#1a2420] truncate">
                Dapur Besok
              </p>
              <p className="text-[10px] text-[#5c6b64]">
                {kpi.tomorrowCount} pesanan
              </p>
            </div>
          </button>
        ) : null}

        {hasAdminPermission(currentUser, "locations") ? (
          <button
            type="button"
            onClick={() => onNavigate("locations")}
            className="bg-white border border-[#e6dfd3] hover:border-[#0f4c3a] rounded-2xl p-3.5 text-left transition flex items-center gap-3"
          >
            <div className="h-9 w-9 rounded-xl bg-[#e8f1ed] text-[#0f4c3a] flex items-center justify-center shrink-0">
              <MapPin className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#1a2420] truncate">
                Kelola Tempat
              </p>
              <p className="text-[10px] text-[#5c6b64]">
                {activeLocations.length} area aktif
              </p>
            </div>
          </button>
        ) : null}

        {hasAdminPermission(currentUser, "menu") ? (
          <button
            type="button"
            onClick={() => onNavigate("menu")}
            className="bg-white border border-[#e6dfd3] hover:border-[#0f4c3a] rounded-2xl p-3.5 text-left transition flex items-center gap-3"
          >
            <div className="h-9 w-9 rounded-xl bg-[#fbf6ee] text-[#8a5e1e] flex items-center justify-center shrink-0">
              <Utensils className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#1a2420] truncate">
                Menu &amp; PDF
              </p>
              <p className="text-[10px] text-[#5c6b64]">
                {data.menuItems.length} item menu
              </p>
            </div>
          </button>
        ) : null}

        {isMasterAdmin(currentUser) ? (
          <button
            type="button"
            onClick={() => onNavigate("access")}
            className="bg-white border border-[#e6dfd3] hover:border-[#0f4c3a] rounded-2xl p-3.5 text-left transition flex items-center gap-3"
          >
            <div className="h-9 w-9 rounded-xl bg-[#e8f1ed] text-[#0f4c3a] flex items-center justify-center shrink-0">
              <Lock className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#1a2420] truncate">
                Master Akses
              </p>
              <p className="text-[10px] text-[#5c6b64]">
                {data.adminUsers.length} user admin
              </p>
            </div>
          </button>
        ) : null}
      </section>
    </div>
  );
}
