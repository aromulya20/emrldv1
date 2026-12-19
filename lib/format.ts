import type { Reservation } from "./types";
import { formatTanggalId } from "./time";

export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Number.isFinite(amount) ? amount : 0);
}

export function normalizePhoneToWa(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("62")) return digits;
  if (digits.startsWith("0")) return "62" + digits.slice(1);
  if (digits.startsWith("8")) return "62" + digits;
  return digits;
}

export function generateBookingCode(dateStr: string): string {
  const compactDate = dateStr.replace(/-/g, "");
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";
  for (let i = 0; i < 4; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `EMR-${compactDate}-${suffix}`;
}

export function getStatusLabel(status: Reservation["status"]): string {
  switch (status) {
    case "confirmed":
      return "Terkonfirmasi";
    case "cancelled":
      return "Dibatalkan";
    default:
      return "Menunggu Validasi";
  }
}

export function buildCustomerToAdminWaUrl(
  adminWa: string,
  reservation: Reservation,
  receiptUrl: string
): string {
  const target = normalizePhoneToWa(adminWa);
  const makanan = reservation.items
    .filter((i) => i.category === "makanan")
    .map((i) => `- ${i.name} x${i.quantity}`)
    .join("\n");
  const minuman = reservation.items
    .filter((i) => i.category === "minuman")
    .map((i) => `- ${i.name} x${i.quantity}`)
    .join("\n");

  const lines = [
    `Halo Admin, saya ingin mengirim *Bukti Pemesanan Reservasi*`,
    ``,
    `Kode Booking: *${reservation.code}*`,
    `Nama: ${reservation.customerName}`,
    `No. HP: ${reservation.customerPhone}`,
    `Tanggal: ${formatTanggalId(reservation.reservationDate)}`,
    `Lokasi: ${reservation.locationName} (${reservation.seatCount} kursi)`,
    ``,
    ...(makanan ? [`*Makanan:*`, makanan, ``] : []),
    ...(minuman ? [`*Minuman:*`, minuman, ``] : []),
    `Total Estimasi: ${formatRupiah(reservation.subtotal)}`,
    `DP Ditransfer: *${formatRupiah(reservation.dpAmount)}*`,
    ...(reservation.bankTarget ? [`Bank Tujuan: ${reservation.bankTarget}`] : []),
    `Status: ${getStatusLabel(reservation.status)}`,
    ``,
    `Link Bukti: ${receiptUrl}`,
    `Mohon konfirmasi pembayaran saya. Terima kasih!`,
  ];

  return `https://wa.me/${target}?text=${encodeURIComponent(lines.join("\n"))}`;
}

export function buildAdminReminderWaUrl(
  reservation: Reservation,
  restaurantName: string
): string {
  const target = normalizePhoneToWa(reservation.customerPhone);
  const statusText =
    reservation.status === "confirmed"
      ? "sudah TERKONFIRMASI"
      : reservation.status === "cancelled"
        ? "telah DIBATALKAN"
        : "sedang MENUNGGU VALIDASI pembayaran";

  const lines = [
    `Halo Kak *${reservation.customerName}*,`,
    `Ini pengingat reservasi dari *${restaurantName}*`,
    ``,
    `Kode Booking: *${reservation.code}*`,
    `Tanggal: ${formatTanggalId(reservation.reservationDate)}`,
    `Area: ${reservation.locationName}`,
    `Jumlah Kursi: ${reservation.seatCount} orang`,
    `Status: Reservasi Kakak ${statusText}.`,
    ``,
    reservation.status === "confirmed"
      ? `Kami menantikan kehadiran Kakak! Mohon hadir tepat waktu ya.`
      : reservation.status === "pending"
        ? `Tim kami sedang mengecek bukti transfer DP sebesar ${formatRupiah(reservation.dpAmount)}. Bila ada pertanyaan silakan balas pesan ini.`
        : `Jika ada kekeliruan atau ingin melakukan pemesanan ulang, silakan hubungi kami.`,
    ``,
    `Terima kasih — *${restaurantName}*`,
  ];

  return `https://wa.me/${target}?text=${encodeURIComponent(lines.join("\n"))}`;
}

export function escapeCsvCell(val: string | number | null | undefined): string {
  const str = String(val ?? "");
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}
