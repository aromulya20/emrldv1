import { escapeCsvCell, formatRupiah, getStatusLabel } from "./format";
import { mutateDb, readDb, recordBackupLog } from "./db";
import { formatDateTimeWib, getTodayWib, getWibParts } from "./time";
import type { BackupLog, Reservation } from "./types";

function safeProofValue(url: string): string {
  if (!url) return "";
  if (url.startsWith("data:")) {
    return "[Tersimpan di aplikasi]";
  }
  return url;
}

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
    "Reminder Hari-H",
    "Ucapan Terima Kasih",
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
      r.reminderSentAt ? formatDateTimeWib(r.reminderSentAt) : "Belum",
      r.thankYouSentAt ? formatDateTimeWib(r.thankYouSentAt) : "Belum",
      r.customerNote,
      r.adminNote,
      safeProofValue(r.paymentProofUrl),
      formatDateTimeWib(r.createdAt),
    ]
      .map(escapeCsvCell)
      .join(",");
  });

  // Prepend UTF-8 BOM so Excel & Google Sheets display Indonesian chars properly
  return "\uFEFF" + [headers.map(escapeCsvCell).join(","), ...rows].join("\r\n");
}

function escapeHtml(val: string | number | null | undefined): string {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Generates a styled Excel-compatible (.xls) report with Emerald header banner,
 * KPI summary cards, currency formatting, color-coded status pills, wrapped text,
 * and AutoFilter metadata so admins get a clean, informative spreadsheet immediately.
 */
export function buildReservationsExcelHtml(
  reservations: Reservation[],
  restaurantName: string
): string {
  const { dateStr, timeStr } = getWibParts();
  const totalCount = reservations.length;
  const pendingCount = reservations.filter((r) => r.status === "pending").length;
  const confirmedCount = reservations.filter((r) => r.status === "confirmed").length;
  const cancelledCount = reservations.filter((r) => r.status === "cancelled").length;
  const activeSeats = reservations
    .filter((r) => r.status !== "cancelled")
    .reduce((s, r) => s + r.seatCount, 0);
  const confirmedDp = reservations
    .filter((r) => r.status === "confirmed")
    .reduce((s, r) => s + r.dpAmount, 0);
  const totalEstimated = reservations
    .filter((r) => r.status !== "cancelled")
    .reduce((s, r) => s + r.subtotal, 0);

  const bodyRows = reservations
    .map((r, idx) => {
      const bg = idx % 2 === 0 ? "#FFFFFF" : "#FAF8F4";
      const statusBg =
        r.status === "confirmed"
          ? "#D1FAE5"
          : r.status === "cancelled"
            ? "#FFE4E6"
            : "#FEF3C7";
      const statusColor =
        r.status === "confirmed"
          ? "#065F46"
          : r.status === "cancelled"
            ? "#9F1239"
            : "#92400E";

      const makanan =
        r.items
          .filter((i) => i.category === "makanan")
          .map((i) => `${i.name} x${i.quantity}${i.notes ? ` (${i.notes})` : ""}`)
          .join("<br/>") || "-";
      const minuman =
        r.items
          .filter((i) => i.category === "minuman")
          .map((i) => `${i.name} x${i.quantity}${i.notes ? ` (${i.notes})` : ""}`)
          .join("<br/>") || "-";

      const proofCell =
        r.paymentProofUrl && r.paymentProofUrl.startsWith("http")
          ? `<a href="${escapeHtml(r.paymentProofUrl)}">Lihat Bukti TF</a>`
          : escapeHtml(safeProofValue(r.paymentProofUrl) || "-");

      return `<tr style="background:${bg};">
        <td style="font-weight:bold;color:#0F4C3A;">${escapeHtml(r.code)}</td>
        <td style="text-align:center;">${escapeHtml(r.reservationDate)}</td>
        <td>${escapeHtml(r.customerName)}</td>
        <td style="mso-number-format:'\\@';">${escapeHtml(r.customerPhone)}</td>
        <td>${escapeHtml(r.locationName)}</td>
        <td style="text-align:center;font-weight:bold;">${r.seatCount}</td>
        <td>${makanan}</td>
        <td>${minuman}</td>
        <td style="text-align:right;mso-number-format:'&quot;Rp &quot;#,##0';">${r.subtotal}</td>
        <td style="text-align:right;font-weight:bold;mso-number-format:'&quot;Rp &quot;#,##0';">${r.dpAmount}</td>
        <td>${escapeHtml(r.bankTarget || "-")}</td>
        <td>${escapeHtml(r.senderName || "-")}</td>
        <td style="background:${statusBg};color:${statusColor};font-weight:bold;text-align:center;">${escapeHtml(getStatusLabel(r.status))}</td>
        <td style="text-align:center;">${escapeHtml(r.reminderSentAt ? formatDateTimeWib(r.reminderSentAt) : "Belum")}</td>
        <td style="text-align:center;">${escapeHtml(r.thankYouSentAt ? formatDateTimeWib(r.thankYouSentAt) : "Belum")}</td>
        <td style="text-align:center;">${proofCell}</td>
        <td>${escapeHtml(r.customerNote || "-")}</td>
        <td>${escapeHtml(r.adminNote || "-")}</td>
        <td>${escapeHtml(formatDateTimeWib(r.createdAt))}</td>
      </tr>`;
    })
    .join("");

  return `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
<head>
  <meta charset="utf-8" />
  <style>
    body { font-family: Calibri, Arial, sans-serif; font-size: 10pt; color: #1A2420; }
    table { border-collapse: collapse; width: 100%; }
    th, td { border: 1px solid #DFD7C8; padding: 6px 8px; vertical-align: middle; }
    .banner { background: #0F4C3A; color: #FFFFFF; font-size: 15pt; font-weight: bold; text-align: center; padding: 12px; }
    .subbanner { background: #C48F45; color: #FFFFFF; font-size: 9pt; font-weight: bold; text-align: center; padding: 6px; }
    .kpi-label { background: #FAF8F4; color: #5C6B64; font-weight: bold; font-size: 9pt; }
    .kpi-val { background: #E8F1ED; color: #0F4C3A; font-weight: bold; font-size: 11pt; text-align: center; }
    .hdr th { background: #0F4C3A; color: #FFFFFF; font-weight: bold; text-align: center; font-size: 9.5pt; }
  </style>
</head>
<body>
  <table>
    <tr><td colspan="19" class="banner">${escapeHtml(restaurantName.toUpperCase())} — LAPORAN BACKUP RESERVASI</td></tr>
    <tr><td colspan="19" class="subbanner">Diekspor pada ${escapeHtml(dateStr)} ${escapeHtml(timeStr)} WIB | Jadwal Backup Otomatis: 12:00 &amp; 22:00 WIB | Developed by Aro Mulya</td></tr>
    <tr><td colspan="19" style="border:none;height:8px;"></td></tr>
    <tr>
      <td colspan="2" class="kpi-label">Total Reservasi</td>
      <td class="kpi-val">${totalCount}</td>
      <td colspan="2" class="kpi-label">Menunggu Validasi</td>
      <td class="kpi-val" style="background:#FEF3C7;color:#92400E;">${pendingCount}</td>
      <td colspan="2" class="kpi-label">Terkonfirmasi</td>
      <td class="kpi-val" style="background:#D1FAE5;color:#065F46;">${confirmedCount}</td>
      <td colspan="2" class="kpi-label">Dibatalkan</td>
      <td class="kpi-val" style="background:#FFE4E6;color:#9F1239;">${cancelledCount}</td>
      <td colspan="2" class="kpi-label">Kursi Aktif</td>
      <td class="kpi-val">${activeSeats}</td>
      <td colspan="2" class="kpi-label">DP Terkonfirmasi</td>
      <td colspan="2" class="kpi-val" style="background:#FBF6EE;color:#8A5E1E;">${escapeHtml(formatRupiah(confirmedDp))}</td>
    </tr>
    <tr>
      <td colspan="15" style="border:none;font-size:8.5pt;color:#5C6B64;">Total Estimasi Menu (Aktif): <b>${escapeHtml(formatRupiah(totalEstimated))}</b> · Tip: Gunakan tombol <b>Filter</b> di Excel/Google Sheets pada baris header di bawah untuk memfilter Tanggal, Status, Area, atau Nama.</td>
      <td colspan="4" style="border:none;"></td>
    </tr>
    <tr class="hdr">
      <th>Kode Booking</th>
      <th>Tanggal Reservasi</th>
      <th>Nama Pelanggan</th>
      <th>No. HP / WA</th>
      <th>Area / Lokasi</th>
      <th>Kursi</th>
      <th>Menu Makanan</th>
      <th>Menu Minuman</th>
      <th>Estimasi Menu</th>
      <th>DP Ditransfer</th>
      <th>Bank Tujuan</th>
      <th>Nama Pengirim</th>
      <th>Status</th>
      <th>Reminder Hari-H</th>
      <th>Ucapan Terima Kasih</th>
      <th>Bukti Transfer</th>
      <th>Catatan Pelanggan</th>
      <th>Catatan Admin</th>
      <th>Waktu Pesan</th>
    </tr>
    ${bodyRows || `<tr><td colspan="19" style="text-align:center;color:#7A8680;">Belum ada data reservasi.</td></tr>`}
  </table>
</body>
</html>`;
}

export async function runSpreadsheetBackup(options: {
  trigger: "scheduled" | "manual";
  executionId?: string;
  slotLabel?: string;
}): Promise<BackupLog> {
  const db = await readDb();

  if (
    options.executionId &&
    db.backupLogs.some((b) => b.executionId === options.executionId)
  ) {
    return db.backupLogs.find((b) => b.executionId === options.executionId)!;
  }

  // Clean up expired seat locks on every scheduled run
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
  const slotLabel =
    options.slotLabel || (options.trigger === "scheduled" ? "Terjadwal" : "Manual");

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
    reminderSentAt: r.reminderSentAt
      ? formatDateTimeWib(r.reminderSentAt)
      : "Belum",
    thankYouSentAt: r.thankYouSentAt
      ? formatDateTimeWib(r.thankYouSentAt)
      : "Belum",
    paymentProofUrl: safeProofValue(r.paymentProofUrl),
    customerNote: r.customerNote,
    adminNote: r.adminNote,
    createdAt: formatDateTimeWib(r.createdAt),
  }));

  if (!webhookUrl) {
    const log = await recordBackupLog({
      trigger: options.trigger,
      status: "skipped",
      rowCount: rowsPayload.length,
      destination: `Google Sheets (${slotLabel})`,
      message:
        "URL Google Apps Script Web App belum dikonfigurasi. Data tetap siap diunduh lewat Export Excel (.xls) / CSV.",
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
        slotLabel,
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
      destination: `${slotLabel} · Google Sheets`,
      message: `Berhasil backup ${rowsPayload.length} reservasi (${slotLabel}) ke Google Sheets.`,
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
      destination: `${slotLabel} · Google Sheets`,
      message,
      executionId: options.executionId ?? "",
    });
    return log!;
  }
}

export { GOOGLE_APPS_SCRIPT_TEMPLATE } from "./apps-script-template";
