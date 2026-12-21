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
      <section className="rounded-[28px] bg-emerald-mesh text-white p-5 sm:p-7 shadow-[0_18px_38px_-18px_rgba(7,45,34,0.65)] relative overflow-hidden">
        <div className="absolute -right-12 -top-12 h-48 w-48 rounded-full bg-[#f0cf95]/20 blur-3xl pointer-events-none" />
        <div className="absolute left-1/3 -bottom-16 h-40 w-40 rounded-full bg-emerald-400/15 blur-3xl pointer-events-none" />
        <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 border border-white/15 backdrop-blur-sm px-3 py-1 text-[11px] font-semibold">
                <span
                  className={`h-2 w-2 rounded-full ${
                    operational.isOpen
                      ? "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.75)]"
                      : "bg-rose-400"
                  }`}
                />
                {operational.isOpen ? "Reservasi Dibuka" : "Reservasi Tutup"} ·{" "}
                {operational.currentTimeWib} WIB
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#f3cf92]/20 border border-[#f3cf92]/40 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#f8dfb2]">
                <Sparkles className="h-3 w-3" />
                {currentUser.role === "master"
                  ? "Master Admin"
                  : "Admin Operasional"}
              </span>
            </div>

            <h2 className="font-serif text-2xl sm:text-[34px] font-bold leading-tight tracking-tight">
              Halo, {currentUser.fullName}
            </h2>
            <p className="text-xs sm:text-sm text-[#d6e7df]">
              Ringkasan performa reservasi <strong>{settings.restaurantName}</strong>{" "}
              — {formatTanggalId(todayWib)}.
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5 shrink-0">
            {hasAdminPermission(currentUser, "reservations") ? (
              <button
                type="button"
                onClick={() => onNavigate("reservations")}
                className="btn-gold h-10.5 px-4 rounded-xl text-xs font-bold inline-flex items-center gap-1.5"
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
                className="h-10.5 px-4 rounded-xl bg-white/12 hover:bg-white/22 border border-white/15 backdrop-blur-sm text-white text-xs font-semibold inline-flex items-center gap-1.5 transition"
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
        <div className="surface-card surface-card-hover rounded-3xl p-4 sm:p-5 border-t-4 border-t-amber-400">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-bold text-amber-800">
              Menunggu Validasi
            </p>
            <span className="h-8 w-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <Clock className="h-4 w-4" />
            </span>
          </div>
          <p className="text-2xl sm:text-3xl font-bold text-amber-700 mt-2 tracking-tight">
            {kpi.pendingCount}
          </p>
          <p className="text-[11px] text-[#6d7c75] mt-1 truncate">
            DP pending: {formatRupiah(kpi.pendingDp)}
          </p>
        </div>

        <div className="surface-card surface-card-hover rounded-3xl p-4 sm:p-5 border-t-4 border-t-emerald-500">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-bold text-[#0e4a38]">
              Terkonfirmasi
            </p>
            <span className="h-8 w-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <TrendingUp className="h-4 w-4" />
            </span>
          </div>
          <p className="text-2xl sm:text-3xl font-bold text-[#0e4a38] mt-2 tracking-tight">
            {kpi.confirmedCount}
          </p>
          <p className="text-[11px] text-[#586760] mt-1 truncate">
            DP masuk: {formatRupiah(kpi.confirmedDp)}
          </p>
        </div>

        <div className="surface-card surface-card-hover rounded-3xl p-4 sm:p-5 border-t-4 border-t-[#0e4a38]">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-bold text-[#4e5d56]">
              Kursi Terpesan
            </p>
            <span className="h-8 w-8 rounded-xl bg-[#eaf3ee] text-[#0e4a38] flex items-center justify-center shrink-0">
              <Users className="h-4 w-4" />
            </span>
          </div>
          <p className="text-2xl sm:text-3xl font-bold text-[#17211d] mt-2 tracking-tight">
            {kpi.todaySeats}
            <span className="text-xs font-medium text-[#7a8680]">
              {" "}
              / {totalCapacity}
            </span>
          </p>
          <p className="text-[11px] text-[#586760] mt-1">
            Hari ini ({kpi.todayCount}) · Besok: {kpi.tomorrowSeats} kursi
          </p>
        </div>

        <div className="surface-card surface-card-hover rounded-3xl p-4 sm:p-5 border-t-4 border-t-[#c9964c]">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-bold text-[#8a5d1c]">
              Estimasi Pre-Order
            </p>
            <span className="h-8 w-8 rounded-xl bg-[#faf3e6] text-[#b5802e] flex items-center justify-center shrink-0">
              <Utensils className="h-4 w-4" />
            </span>
          </div>
          <p className="text-lg sm:text-2xl font-bold text-[#8a5d1c] mt-2.5 truncate tracking-tight">
            {formatRupiah(kpi.totalEstimated)}
          </p>
          <p className="text-[11px] text-[#7a6342] mt-1">
            Dari {kpi.totalReservations} total reservasi
          </p>
        </div>
      </div>

      {/* Middle Grid: 7-Day Chart + Today Occupancy */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        {/* 7-Day Booking Chart */}
        <section className="lg:col-span-3 surface-card rounded-[26px] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#17211d] inline-flex items-center gap-2">
                <span className="h-7 w-7 rounded-xl bg-[#eaf3ee] text-[#0e4a38] flex items-center justify-center">
                  <Calendar className="h-3.5 w-3.5" />
                </span>
                Tren Kursi 7 Hari Ke Depan
              </h3>
              <p className="text-[11px] text-[#586760] mt-0.5 pl-9">
                Kapasitas harian total: <strong>{totalCapacity} kursi</strong>
              </p>
            </div>
            <div className="flex items-center gap-3 text-[10px] font-semibold text-[#586760] bg-[#f7f4ee] px-3 py-1.5 rounded-full">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-gradient-to-t from-[#0b3d2e] to-[#1a7357]" />
                Terpesan
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-gradient-to-t from-[#b5802e] to-[#e4bd79]" />
                Di-lock
              </span>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-2.5 items-end h-48 pt-4">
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
                  <span className="text-[11px] font-bold text-[#0e4a38] mb-1.5">
                    {totalUsed}
                  </span>
                  <div className="w-full max-w-11 h-30 bg-[#f2eee6] rounded-xl overflow-hidden flex flex-col justify-end p-0.5">
                    {day.locked > 0 ? (
                      <div
                        className="w-full rounded-t-md bg-gradient-to-t from-[#b8822e] to-[#e5bf7b] transition-all duration-300"
                        style={{ height: `${Math.max(lockedPct, 7)}%` }}
                      />
                    ) : null}
                    {day.seats > 0 ? (
                      <div
                        className={`w-full bg-gradient-to-t from-[#0b3d2e] to-[#176e53] group-hover:from-[#083024] group-hover:to-[#1d8564] transition-all duration-300 ${
                          day.locked > 0 ? "rounded-b-md" : "rounded-lg"
                        }`}
                        style={{ height: `${Math.max(reservedPct, 7)}%` }}
                      />
                    ) : null}
                  </div>
                  <span className="text-[11px] font-bold text-[#17211d] mt-2 leading-none">
                    {day.day}
                  </span>
                  <span className="text-[9px] text-[#73827b] mt-0.5 truncate max-w-full">
                    {day.weekday}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Occupancy per Area Today */}
        <section className="lg:col-span-2 surface-card rounded-[26px] p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#17211d] inline-flex items-center gap-2">
                <span className="h-7 w-7 rounded-xl bg-[#eaf3ee] text-[#0e4a38] flex items-center justify-center">
                  <MapPin className="h-3.5 w-3.5" />
                </span>
                Okupansi Area Hari Ini
              </h3>
              <p className="text-[11px] text-[#586760] mt-0.5 pl-9">
                Termasuk kursi terpesan &amp; dikunci
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenLocksModal}
              className="rounded-full bg-[#faf3e6] hover:bg-[#f4e6ca] border border-[#e7d3aa] px-2.5 py-1 text-[10px] font-bold text-[#8a5d1c] inline-flex items-center gap-1 transition"
            >
              <Lock className="h-3 w-3" />
              {liveLockedSeatsTotal} lock
            </button>
          </div>

          <div className="space-y-3.5">
            {locationStatsToday.length === 0 ? (
              <p className="text-xs text-[#73827b] py-4 text-center">
                Belum ada area aktif.
              </p>
            ) : (
              locationStatsToday.map((loc) => (
                <div key={loc.id} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className="font-semibold text-[#17211d] truncate">
                      {loc.name}
                    </span>
                    <span className="text-[11px] font-bold text-[#0e4a38] shrink-0">
                      {loc.reserved + loc.locked} / {loc.totalSeats} kursi
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-[#efeae0] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        loc.pct >= 85
                          ? "bg-gradient-to-r from-rose-500 to-rose-400"
                          : loc.pct >= 50
                            ? "bg-gradient-to-r from-[#b8822e] to-[#e4bd79]"
                            : "bg-gradient-to-r from-[#0b3d2e] to-[#1a7357]"
                      }`}
                      style={{ width: `${loc.pct}%` }}
                    />
                  </div>
                  <p className="text-[10px] text-[#73827b]">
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
        <section className="lg:col-span-3 surface-card rounded-[26px] p-5 sm:p-6 space-y-3">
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
          <section className="surface-card rounded-[26px] p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#17211d]">
              Menu Pre-Order Terpopuler
            </h3>
            <div className="space-y-2.5 text-xs">
              <div>
                <p className="text-[10px] font-bold uppercase text-[#8a5d1c] inline-flex items-center gap-1 mb-1">
                  <Utensils className="h-3 w-3" /> Makanan
                </p>
                {topMenu.makanan.length === 0 ? (
                  <p className="text-[11px] text-[#73827b]">Belum ada data.</p>
                ) : (
                  topMenu.makanan.map(([name, qty]) => (
                    <div
                      key={name}
                      className="flex justify-between gap-2 py-0.5"
                    >
                      <span className="text-[#17211d] truncate">{name}</span>
                      <span className="font-bold text-[#8a5d1c] shrink-0">
                        {qty}×
                      </span>
                    </div>
                  ))
                )}
              </div>

              <div className="pt-2 border-t border-[#f0ebe2]">
                <p className="text-[10px] font-bold uppercase text-[#0e4a38] inline-flex items-center gap-1 mb-1">
                  <Coffee className="h-3 w-3" /> Minuman
                </p>
                {topMenu.minuman.length === 0 ? (
                  <p className="text-[11px] text-[#73827b]">Belum ada data.</p>
                ) : (
                  topMenu.minuman.map(([name, qty]) => (
                    <div
                      key={name}
                      className="flex justify-between gap-2 py-0.5"
                    >
                      <span className="text-[#17211d] truncate">{name}</span>
                      <span className="font-bold text-[#0e4a38] shrink-0">
                        {qty}×
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </section>

          <section className="bg-gradient-to-br from-[#eef5f1] to-[#e4eee8] border border-[#d0e1d7] rounded-[26px] p-5 space-y-2 text-xs">
            <p className="font-bold text-[#0e4a38] inline-flex items-center gap-1.5">
              <DatabaseBackup className="h-4 w-4" />
              Status Sistem &amp; Backup
            </p>
            <div className="flex justify-between">
              <span className="text-[#4e6359]">Database</span>
              <span className="font-semibold text-[#17211d]">
                {storageMode.database === "neon-postgres"
                  ? "Neon Postgres"
                  : "Local JSON"}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#4e6359]">Media Upload</span>
              <span className="font-semibold text-[#17211d]">
                {storageMode.uploads === "vercel-blob"
                  ? "Vercel Blob"
                  : "Local Disk"}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#4e6359]">Backup Otomatis</span>
              <span className="font-semibold text-[#8a5d1c]">
                12:00 &amp; 22:00 WIB
              </span>
            </div>
            {lastBackup ? (
              <p className="text-[10px] text-[#4e6359] pt-1.5 border-t border-[#cce0d4]">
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
            className="surface-card surface-card-hover hover:border-[#0e4a38]/50 rounded-2xl p-4 text-left flex items-center gap-3"
          >
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-[#fcf4e4] to-[#f4e4c2] text-[#8a5d1c] flex items-center justify-center shrink-0">
              <ChefHat className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#17211d] truncate">
                Dapur Besok
              </p>
              <p className="text-[10px] text-[#586760]">
                {kpi.tomorrowCount} pesanan
              </p>
            </div>
          </button>
        ) : null}

        {hasAdminPermission(currentUser, "locations") ? (
          <button
            type="button"
            onClick={() => onNavigate("locations")}
            className="surface-card surface-card-hover hover:border-[#0e4a38]/50 rounded-2xl p-4 text-left flex items-center gap-3"
          >
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-[#ebf4ef] to-[#d7e8df] text-[#0e4a38] flex items-center justify-center shrink-0">
              <MapPin className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#17211d] truncate">
                Kelola Tempat
              </p>
              <p className="text-[10px] text-[#586760]">
                {activeLocations.length} area aktif
              </p>
            </div>
          </button>
        ) : null}

        {hasAdminPermission(currentUser, "menu") ? (
          <button
            type="button"
            onClick={() => onNavigate("menu")}
            className="surface-card surface-card-hover hover:border-[#0e4a38]/50 rounded-2xl p-4 text-left flex items-center gap-3"
          >
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-[#fcf4e4] to-[#f4e4c2] text-[#8a5d1c] flex items-center justify-center shrink-0">
              <Utensils className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#17211d] truncate">
                Menu &amp; PDF
              </p>
              <p className="text-[10px] text-[#586760]">
                {data.menuItems.length} item menu
              </p>
            </div>
          </button>
        ) : null}

        {isMasterAdmin(currentUser) ? (
          <button
            type="button"
            onClick={() => onNavigate("access")}
            className="surface-card surface-card-hover hover:border-[#0e4a38]/50 rounded-2xl p-4 text-left flex items-center gap-3"
          >
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-[#ebf4ef] to-[#d7e8df] text-[#0e4a38] flex items-center justify-center shrink-0">
              <Lock className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#17211d] truncate">
                Master Akses
              </p>
              <p className="text-[10px] text-[#586760]">
                {data.adminUsers.length} user admin
              </p>
            </div>
          </button>
        ) : null}
      </section>
    </div>
  );
}
