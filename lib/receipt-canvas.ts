"use client";

import { formatRupiah, getStatusLabel } from "./format";
import { formatDateTimeWib, formatTanggalId } from "./time";
import type { Reservation } from "./types";

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number
): number {
  const words = text.split(" ");
  let line = "";
  let currentY = y;

  for (let i = 0; i < words.length; i++) {
    const testLine = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(testLine).width > maxWidth && line) {
      ctx.fillText(line, x, currentY);
      line = words[i];
      currentY += lineHeight;
    } else {
      line = testLine;
    }
  }
  if (line) {
    ctx.fillText(line, x, currentY);
    currentY += lineHeight;
  }
  return currentY;
}

/**
 * Generate a crisp, shareable PNG receipt using native Canvas API
 * (works offline, instant on Android & iOS, zero heavy dependencies).
 */
export function downloadReceiptPng(
  reservation: Reservation,
  restaurantName: string,
  address: string
): void {
  const width = 900;
  const makanan = reservation.items.filter((i) => i.category === "makanan");
  const minuman = reservation.items.filter((i) => i.category === "minuman");
  const itemRowsCount =
    makanan.length +
    minuman.length +
    (makanan.length > 0 ? 1 : 0) +
    (minuman.length > 0 ? 1 : 0);

  const height = Math.max(1060, 760 + itemRowsCount * 40);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  // Outer cream backdrop
  ctx.fillStyle = "#faf8f4";
  ctx.fillRect(0, 0, width, height);

  // Header emerald banner
  ctx.fillStyle = "#0f4c3a";
  ctx.fillRect(0, 0, width, 220);

  // Gold accent bar
  ctx.fillStyle = "#c48f45";
  ctx.fillRect(0, 220, width, 6);

  // Brand name
  ctx.fillStyle = "#f8f1e4";
  ctx.font = "600 18px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("BUKTI PEMESANAN RESERVASI", width / 2, 62);

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 44px Georgia, serif";
  ctx.fillText(restaurantName, width / 2, 118);

  ctx.fillStyle = "#d9e6e0";
  ctx.font = "400 20px sans-serif";
  ctx.fillText(address.slice(0, 62), width / 2, 158);

  // Status badge pill
  const statusLabel = getStatusLabel(reservation.status).toUpperCase();
  const statusBg =
    reservation.status === "confirmed"
      ? "#10b981"
      : reservation.status === "cancelled"
        ? "#e11d48"
        : "#d97706";
  ctx.fillStyle = statusBg;
  ctx.beginPath();
  ctx.roundRect(width / 2 - 140, 174, 280, 34, 17);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 16px sans-serif";
  ctx.fillText(statusLabel, width / 2, 197);

  // Card body
  const cardX = 56;
  const cardW = width - cardX * 2;
  let y = 266;

  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = "#e6dfd3";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(cardX, y, cardW, height - y - 90, 24);
  ctx.fill();
  ctx.stroke();

  y += 50;
  ctx.textAlign = "left";
  ctx.fillStyle = "#5c6b64";
  ctx.font = "600 16px sans-serif";
  ctx.fillText("KODE BOOKING", cardX + 40, y);

  ctx.textAlign = "right";
  ctx.fillStyle = "#5c6b64";
  ctx.fillText("WAKTU PESAN", cardX + cardW - 40, y);

  y += 38;
  ctx.textAlign = "left";
  ctx.fillStyle = "#0f4c3a";
  ctx.font = "bold 34px monospace";
  ctx.fillText(reservation.code, cardX + 40, y);

  ctx.textAlign = "right";
  ctx.fillStyle = "#1a2420";
  ctx.font = "500 18px sans-serif";
  ctx.fillText(formatDateTimeWib(reservation.createdAt), cardX + cardW - 40, y - 4);

  // Divider
  y += 28;
  ctx.strokeStyle = "#e6dfd3";
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.moveTo(cardX + 40, y);
  ctx.lineTo(cardX + cardW - 40, y);
  ctx.stroke();
  ctx.setLineDash([]);

  // Info rows
  const drawRow = (label: string, value: string) => {
    y += 38;
    ctx.textAlign = "left";
    ctx.fillStyle = "#5c6b64";
    ctx.font = "500 20px sans-serif";
    ctx.fillText(label, cardX + 40, y);

    ctx.textAlign = "right";
    ctx.fillStyle = "#1a2420";
    ctx.font = "600 21px sans-serif";
    ctx.fillText(value, cardX + cardW - 40, y);
  };

  drawRow("Nama Pelanggan", reservation.customerName);
  drawRow("Nomor HP / WA", reservation.customerPhone);
  drawRow("Tanggal Reservasi", formatTanggalId(reservation.reservationDate));
  drawRow("Area / Kelompok Lokasi", reservation.locationName);
  drawRow("Jumlah Kursi", `${reservation.seatCount} orang`);

  // Divider
  y += 30;
  ctx.strokeStyle = "#e6dfd3";
  ctx.beginPath();
  ctx.moveTo(cardX + 40, y);
  ctx.lineTo(cardX + cardW - 40, y);
  ctx.stroke();

  // Menu section
  y += 42;
  ctx.textAlign = "left";
  ctx.fillStyle = "#0f4c3a";
  ctx.font = "bold 20px sans-serif";
  ctx.fillText("RINGKASAN PESANAN MENU", cardX + 40, y);

  if (reservation.items.length === 0) {
    y += 36;
    ctx.fillStyle = "#5c6b64";
    ctx.font = "400 19px sans-serif";
    ctx.fillText("Menu dipesan di tempat.", cardX + 40, y);
  } else {
    const drawMenuGroup = (title: string, items: typeof makanan) => {
      if (items.length === 0) return;
      y += 36;
      ctx.textAlign = "left";
      ctx.fillStyle = "#c48f45";
      ctx.font = "bold 17px sans-serif";
      ctx.fillText(title, cardX + 40, y);

      for (const item of items) {
        y += 32;
        ctx.textAlign = "left";
        ctx.fillStyle = "#1a2420";
        ctx.font = "500 19px sans-serif";
        ctx.fillText(`${item.name}  ×${item.quantity}`, cardX + 40, y);

        ctx.textAlign = "right";
        ctx.fillStyle = "#1a2420";
        ctx.font = "600 19px sans-serif";
        ctx.fillText(
          formatRupiah(item.price * item.quantity),
          cardX + cardW - 40,
          y
        );
      }
    };
    drawMenuGroup("MAKANAN", makanan);
    drawMenuGroup("MINUMAN", minuman);
  }

  // Totals box
  y += 38;
  ctx.fillStyle = "#f4f7f5";
  ctx.beginPath();
  ctx.roundRect(cardX + 36, y, cardW - 72, 134, 16);
  ctx.fill();

  ctx.textAlign = "left";
  ctx.fillStyle = "#5c6b64";
  ctx.font = "500 20px sans-serif";
  ctx.fillText("Total Estimasi Menu", cardX + 60, y + 42);
  ctx.textAlign = "right";
  ctx.fillStyle = "#1a2420";
  ctx.font = "600 22px sans-serif";
  ctx.fillText(formatRupiah(reservation.subtotal), cardX + cardW - 60, y + 42);

  ctx.textAlign = "left";
  ctx.fillStyle = "#0f4c3a";
  ctx.font = "bold 23px sans-serif";
  ctx.fillText("DP Ditransfer", cardX + 60, y + 88);
  ctx.textAlign = "right";
  ctx.fillStyle = "#0f4c3a";
  ctx.font = "bold 28px sans-serif";
  ctx.fillText(formatRupiah(reservation.dpAmount), cardX + cardW - 60, y + 88);

  if (reservation.bankTarget) {
    ctx.textAlign = "left";
    ctx.fillStyle = "#5c6b64";
    ctx.font = "400 16px sans-serif";
    ctx.fillText(
      `Bank Tujuan: ${reservation.bankTarget}${reservation.senderName ? ` • Pengirim: ${reservation.senderName}` : ""}`,
      cardX + 60,
      y + 118
    );
  }

  y += 164;
  ctx.textAlign = "center";
  ctx.fillStyle = "#5c6b64";
  ctx.font = "400 17px sans-serif";
  drawWrappedText(
    ctx,
    "Tunjukkan bukti pemesanan ini saat tiba di restoran. Pembayaran diverifikasi manual oleh admin.",
    width / 2,
    y,
    cardW - 100,
    24
  );

  // Footer
  ctx.textAlign = "center";
  ctx.fillStyle = "#8d9993";
  ctx.font = "500 16px sans-serif";
  ctx.fillText(
    `Terima kasih telah memesan di ${restaurantName}`,
    width / 2,
    height - 38
  );

  const link = document.createElement("a");
  link.download = `bukti-reservasi-${reservation.code}.png`;
  link.href = canvas.toDataURL("image/png");
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
