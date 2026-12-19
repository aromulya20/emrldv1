import type { OperationalStatus, RestaurantSettings } from "./types";

const WIB_TZ = "Asia/Jakarta";

export function getWibParts(date: Date = new Date()) {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: WIB_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });

  const parts = formatter.formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "00";

  const year = get("year");
  const month = get("month");
  const day = get("day");
  const hourRaw = Number(get("hour"));
  const hour = hourRaw === 24 ? 0 : hourRaw;
  const minute = Number(get("minute"));
  const second = Number(get("second"));

  return {
    dateStr: `${year}-${month}-${day}`,
    timeStr: `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`,
    hour,
    minute,
    second,
  };
}

export function getTodayWib(): string {
  return getWibParts().dateStr;
}

export function getTomorrowWib(): string {
  return addDaysToDateStr(getTodayWib(), 1);
}

export function addDaysToDateStr(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

export function isValidDateStr(dateStr: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(dateStr);
}

export function getOperationalStatus(
  settings: Pick<
    RestaurantSettings,
    "operationalMode" | "openHourWib" | "closeHourWib"
  >,
  now: Date = new Date()
): OperationalStatus {
  const { timeStr, hour, minute } = getWibParts(now);
  const openH = settings.openHourWib;
  const closeH = settings.closeHourWib;
  const pad = (n: number) => `${String(n).padStart(2, "0")}:00`;

  if (settings.operationalMode === "force_closed") {
    return {
      isOpen: false,
      mode: "force_closed",
      currentTimeWib: timeStr,
      currentHourWib: hour,
      currentMinuteWib: minute,
      openHourWib: openH,
      closeHourWib: closeH,
      message: `Sistem reservasi sementara ditutup oleh admin. Jam operasional reguler: ${pad(openH)} – ${pad(closeH)} WIB.`,
    };
  }

  if (settings.operationalMode === "force_open") {
    return {
      isOpen: true,
      mode: "force_open",
      currentTimeWib: timeStr,
      currentHourWib: hour,
      currentMinuteWib: minute,
      openHourWib: openH,
      closeHourWib: closeH,
      message: `Sistem dibuka (mode manual admin).`,
    };
  }

  const isOpen = hour >= openH && hour < closeH;
  return {
    isOpen,
    mode: "auto",
    currentTimeWib: timeStr,
    currentHourWib: hour,
    currentMinuteWib: minute,
    openHourWib: openH,
    closeHourWib: closeH,
    message: isOpen
      ? `Reservasi dibuka hingga pukul ${pad(closeH)} WIB.`
      : `Sistem reservasi sedang tutup (${pad(closeH)} – ${pad(openH)} WIB) untuk backup data harian. Kami beroperasi kembali pukul ${pad(openH)} WIB.`,
  };
}

export function formatTanggalId(dateStr: string): string {
  if (!isValidDateStr(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(dt);
}

export function formatTanggalPendek(dateStr: string): {
  weekday: string;
  day: string;
  month: string;
} {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return {
    weekday: new Intl.DateTimeFormat("id-ID", {
      weekday: "short",
      timeZone: "UTC",
    }).format(dt),
    day: String(d),
    month: new Intl.DateTimeFormat("id-ID", {
      month: "short",
      timeZone: "UTC",
    }).format(dt),
  };
}

export function formatDateTimeWib(isoStr: string): string {
  const dt = new Date(isoStr);
  if (Number.isNaN(dt.getTime())) return isoStr;
  return (
    new Intl.DateTimeFormat("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone: WIB_TZ,
    }).format(dt) + " WIB"
  );
}
