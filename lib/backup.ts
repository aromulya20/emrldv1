import { escapeCsvCell, getStatusLabel } from "./format";
import { mutateDb, readDb, recordBackupLog } from "./db";
import { getTodayWib } from "./time";
import type { BackupLog, Reservation } from "./types";

export function buildReservationsCsv(reservations: Reservation[]): string {
  const headers = [
    "Kode Booking",
    "Tanggal Reservasi",
    "Nama Pelanggan",
    "No HP",
    "Kelompok Lokasi",
    "Jumlah Kursi",
    "Menu Makanan",
    "Menu Minuman",
    "Subtotal Estimasi",
    "DP Ditransfer",
    "Bank Tujuan",
    "Nama Pengirim",
    "Status",
    "Catatan Pelanggan",
    "Catatan Admin",
    "Link Bukti Transfer",
    "Dibuat Pada",
  ];

  const rows = reservations.map((r) => {
    const makanan = r.items
      .filter((i) => i.category === "makanan")
      .map((i) => `${i.name} x${i.quantity}${i.notes ? ` (${i.notes})` : ""}`)
      .join("; ");
    const minuman = r.items
      .filter((i) => i.category === "minuman")
      .map((i) => `${i.name} x${i.quantity}${i.notes ? ` (${i.notes})` : ""}`)
      .join("; ");

    return [
      r.code,
      r.reservationDate,
      r.customerName,
      r.customerPhone,
      r.locationName,
      r.seatCount,
      makanan,
      minuman,
      r.subtotal,
      r.dpAmount,
      r.bankTarget,
      r.senderName,
      getStatusLabel(r.status),
      r.customerNote,
      r.adminNote,
      r.paymentProofUrl.startsWith("data:")
        ? "[Gambar tersimpan di aplikasi - aktifkan Vercel Blob]"
        : r.paymentProofUrl,
      r.createdAt,
    ]
      .map(escapeCsvCell)
      .join(",");
  });

  // Prepend UTF-8 BOM so Microsoft Excel & Google Sheets display Indonesian chars properly
  return "\uFEFF" + [headers.map(escapeCsvCell).join(","), ...rows].join("\r\n");
}

export async function runSpreadsheetBackup(options: {
  trigger: "scheduled" | "manual";
  executionId?: string;
}): Promise<BackupLog> {
  const db = await readDb();

  if (
    options.executionId &&
    db.backupLogs.some((b) => b.executionId === options.executionId)
  ) {
    return db.backupLogs.find((b) => b.executionId === options.executionId)!;
  }

  // On scheduled 22:00 WIB run, clean up expired seat locks as well
  await mutateDb((state) => {
    const nowMs = Date.now();
    state.seatLocks = state.seatLocks.filter(
      (l) => new Date(l.expiresAt).getTime() > nowMs
    );
  });

  const webhookUrl =
    db.settings.googleSheetsWebhookUrl?.trim() ||
    process.env.GOOGLE_SHEETS_WEBHOOK_URL?.trim() ||
    "";
  const secret =
    db.settings.googleSheetsBackupSecret?.trim() ||
    process.env.GOOGLE_SHEETS_BACKUP_SECRET?.trim() ||
    "";

  const rowsPayload = db.reservations.map((r) => ({
    code: r.code,
    reservationDate: r.reservationDate,
    customerName: r.customerName,
    customerPhone: r.customerPhone,
    locationName: r.locationName,
    seatCount: r.seatCount,
    makanan: r.items
      .filter((i) => i.category === "makanan")
      .map((i) => `${i.name} x${i.quantity}`)
      .join("; "),
    minuman: r.items
      .filter((i) => i.category === "minuman")
      .map((i) => `${i.name} x${i.quantity}`)
      .join("; "),
    subtotal: r.subtotal,
    dpAmount: r.dpAmount,
    bankTarget: r.bankTarget,
    senderName: r.senderName,
    status: getStatusLabel(r.status),
    paymentProofUrl: r.paymentProofUrl.startsWith("data:")
      ? "[Gambar tersimpan di aplikasi - aktifkan Vercel Blob untuk link URL]"
      : r.paymentProofUrl,
    customerNote: r.customerNote,
    adminNote: r.adminNote,
    createdAt: r.createdAt,
  }));

  if (!webhookUrl) {
    const log = await recordBackupLog({
      trigger: options.trigger,
      status: "skipped",
      rowCount: rowsPayload.length,
      destination: "Google Sheets Webhook (belum diatur)",
      message:
        "URL Google Apps Script Web App belum dikonfigurasi. Data siap diunduh via tombol Export CSV.",
      executionId: options.executionId ?? "",
    });
    return (
      log ?? {
        id: "dup",
        trigger: options.trigger,
        status: "skipped",
        rowCount: rowsPayload.length,
        destination: "Google Sheets Webhook",
        message: "Duplikat eksekusi dilewati.",
        executionId: options.executionId ?? "",
        createdAt: new Date().toISOString(),
      }
    );
  }

  try {
    const response = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        secret,
        backupDate: getTodayWib(),
        restaurantName: db.settings.restaurantName,
        trigger: options.trigger,
        rows: rowsPayload,
      }),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => "");
      throw new Error(
        `HTTP ${response.status} dari Google Sheets webhook. ${errText.slice(0, 120)}`
      );
    }

    const log = await recordBackupLog({
      trigger: options.trigger,
      status: "success",
      rowCount: rowsPayload.length,
      destination: webhookUrl.slice(0, 80),
      message: `Berhasil mengirim ${rowsPayload.length} baris reservasi ke Google Sheets.`,
      executionId: options.executionId ?? "",
    });

    return log!;
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal menghubungi Google Sheets.";
    const log = await recordBackupLog({
      trigger: options.trigger,
      status: "failed",
      rowCount: rowsPayload.length,
      destination: webhookUrl.slice(0, 80),
      message,
      executionId: options.executionId ?? "",
    });
    return log!;
  }
}

export { GOOGLE_APPS_SCRIPT_TEMPLATE } from "./apps-script-template";
