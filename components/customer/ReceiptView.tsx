"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  MapPin,
  MessageCircle,
  Users,
  XCircle,
  Utensils,
  Coffee,
  Camera,
} from "lucide-react";
import {
  buildCustomerToAdminWaUrl,
  formatRupiah,
  getStatusLabel,
} from "@/lib/format";
import { downloadReceiptPng } from "@/lib/receipt-canvas";
import { formatDateTimeWib, formatTanggalId } from "@/lib/time";
import type { Reservation } from "@/lib/types";
import SiteFooter from "@/components/SiteFooter";

interface ReceiptViewProps {
  reservation: Reservation;
  restaurantName: string;
  address: string;
  adminWhatsapp: string;
  onResetToHome?: () => void;
}

export default function ReceiptView({
  reservation,
  restaurantName,
  address,
  adminWhatsapp,
  onResetToHome,
}: ReceiptViewProps) {
  const [receiptUrl, setReceiptUrl] = useState("");
  const [downloaded, setDownloaded] = useState(false);

  useEffect(() => {
    setReceiptUrl(
      `${window.location.origin}/bukti/${encodeURIComponent(reservation.code)}`
    );
  }, [reservation.code]);

  const makanan = reservation.items.filter((i) => i.category === "makanan");
  const minuman = reservation.items.filter((i) => i.category === "minuman");

  const statusMeta =
    reservation.status === "confirmed"
      ? {
          icon: CheckCircle2,
          bg: "bg-emerald-50 border-emerald-200 text-emerald-800",
          pill: "bg-emerald-500 text-white",
          desc: "Pembayaran telah diverifikasi admin. Kami menantikan kehadiran Anda!",
        }
      : reservation.status === "cancelled"
        ? {
            icon: XCircle,
            bg: "bg-rose-50 border-rose-200 text-rose-800",
            pill: "bg-rose-500 text-white",
            desc: reservation.adminNote
              ? `Reservasi dibatalkan: ${reservation.adminNote}`
              : "Reservasi ini dibatalkan oleh admin.",
          }
        : {
            icon: Clock,
            bg: "bg-amber-50 border-amber-200 text-amber-800",
            pill: "bg-amber-500 text-white",
            desc: "Pesanan Anda sudah masuk ke sistem beserta bukti transfer DP dan sedang menunggu validasi oleh admin.",
          };

  const StatusIcon = statusMeta.icon;
  const waHref = buildCustomerToAdminWaUrl(
    adminWhatsapp,
    reservation,
    receiptUrl || `/bukti/${reservation.code}`
  );

  const handleDownload = () => {
    downloadReceiptPng(reservation, restaurantName, address);
    setDownloaded(true);
    setTimeout(() => setDownloaded(false), 3000);
  };

  return (
    <main className="min-h-dvh bg-[#faf8f4] py-6 px-4 pb-16">
      <div className="max-w-lg mx-auto space-y-4">
        <div className="flex items-center justify-between no-print">
          {onResetToHome ? (
            <button
              type="button"
              onClick={onResetToHome}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#5c6b64] hover:text-[#0f4c3a]"
            >
              <ArrowLeft className="h-4 w-4" />
              Kembali ke Beranda
            </button>
          ) : (
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#5c6b64] hover:text-[#0f4c3a]"
            >
              <ArrowLeft className="h-4 w-4" />
              Kembali ke Beranda
            </Link>
          )}
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#5c6b64]">
            <Camera className="h-3.5 w-3.5" />
            Siap di-screenshot
          </span>
        </div>

        {/* Screenshot-friendly digital receipt */}
        <article className="bg-white border border-[#e6dfd3] rounded-3xl overflow-hidden shadow-md">
          <div className="bg-[#0f4c3a] px-6 py-6 text-center text-white border-b-4 border-[#c48f45]">
            <p className="text-[11px] uppercase tracking-[0.22em] text-[#d9e6e0] font-semibold">
              Bukti Pembayaran & Pemesanan
            </p>
            <h1 className="font-serif text-3xl font-semibold mt-1">
              {restaurantName}
            </h1>
            <p className="text-xs text-[#d9e6e0] mt-1">{address}</p>

            <div
              className={`mt-4 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-bold ${statusMeta.pill}`}
            >
              <StatusIcon className="h-3.5 w-3.5" />
              {getStatusLabel(reservation.status)}
            </div>
          </div>

          <div className="p-5 sm:p-6 space-y-5">
            <div className={`rounded-2xl border p-3.5 text-xs leading-relaxed ${statusMeta.bg}`}>
              {statusMeta.desc}
            </div>

            <div className="flex items-center justify-between gap-2 pb-4 border-b border-dashed border-[#dfd7c8]">
              <div>
                <p className="text-[11px] uppercase tracking-wider text-[#5c6b64] font-semibold">
                  Kode Booking
                </p>
                <p className="text-xl font-mono font-bold text-[#0f4c3a] tracking-wide mt-0.5">
                  {reservation.code}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[11px] uppercase tracking-wider text-[#5c6b64] font-semibold">
                  Waktu Pesan
                </p>
                <p className="text-xs font-medium text-[#1a2420] mt-1">
                  {formatDateTimeWib(reservation.createdAt)}
                </p>
              </div>
            </div>

            {/* Detail Customer & Lokasi */}
            <div className="grid grid-cols-1 gap-3 text-sm">
              <div className="flex justify-between gap-3">
                <span className="text-[#5c6b64]">Nama Pelanggan</span>
                <span className="font-semibold text-[#1a2420] text-right">
                  {reservation.customerName}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[#5c6b64]">Nomor HP / WA</span>
                <span className="font-semibold text-[#1a2420] text-right">
                  {reservation.customerPhone}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="inline-flex items-center gap-1.5 text-[#5c6b64]">
                  <Calendar className="h-4 w-4 text-[#0f4c3a]" /> Tanggal
                </span>
                <span className="font-semibold text-[#1a2420] text-right">
                  {formatTanggalId(reservation.reservationDate)}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="inline-flex items-center gap-1.5 text-[#5c6b64]">
                  <MapPin className="h-4 w-4 text-[#0f4c3a]" /> Lokasi
                </span>
                <span className="font-semibold text-[#1a2420] text-right">
                  {reservation.locationName}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="inline-flex items-center gap-1.5 text-[#5c6b64]">
                  <Users className="h-4 w-4 text-[#0f4c3a]" /> Jumlah Kursi
                </span>
                <span className="font-semibold text-[#1a2420] text-right">
                  {reservation.seatCount} orang
                </span>
              </div>
            </div>

            {/* Menu Dipisah Makanan & Minuman */}
            <div className="pt-4 border-t border-dashed border-[#dfd7c8] space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-[#0f4c3a]">
                Daftar Pesanan Menu
              </p>

              {reservation.items.length === 0 ? (
                <p className="text-xs text-[#5c6b64]">
                  Tidak ada pre-order menu (pesan di tempat).
                </p>
              ) : (
                <>
                  {makanan.length > 0 ? (
                    <div className="space-y-1.5">
                      <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase text-[#8a5e1e]">
                        <Utensils className="h-3.5 w-3.5" /> Makanan
                      </p>
                      {makanan.map((item) => (
                        <div
                          key={item.menuItemId}
                          className="flex justify-between text-sm gap-2"
                        >
                          <div>
                            <span className="text-[#1a2420] font-medium">
                              {item.name}
                            </span>{" "}
                            <span className="text-[#5c6b64] text-xs">
                              ×{item.quantity}
                            </span>
                            {item.notes ? (
                              <p className="text-[11px] text-[#7a8680] italic">
                                Catatan: {item.notes}
                              </p>
                            ) : null}
                          </div>
                          <span className="font-semibold text-[#1a2420] shrink-0">
                            {formatRupiah(item.price * item.quantity)}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : null}

                  {minuman.length > 0 ? (
                    <div className="space-y-1.5 pt-2">
                      <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase text-[#0f4c3a]">
                        <Coffee className="h-3.5 w-3.5" /> Minuman
                      </p>
                      {minuman.map((item) => (
                        <div
                          key={item.menuItemId}
                          className="flex justify-between text-sm gap-2"
                        >
                          <div>
                            <span className="text-[#1a2420] font-medium">
                              {item.name}
                            </span>{" "}
                            <span className="text-[#5c6b64] text-xs">
                              ×{item.quantity}
                            </span>
                            {item.notes ? (
                              <p className="text-[11px] text-[#7a8680] italic">
                                Catatan: {item.notes}
                              </p>
                            ) : null}
                          </div>
                          <span className="font-semibold text-[#1a2420] shrink-0">
                            {formatRupiah(item.price * item.quantity)}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </>
              )}
            </div>

            {/* Payment Summary */}
            <div className="rounded-2xl bg-[#f4f7f5] border border-[#dce6e0] p-4 space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-[#5c6b64]">Total Estimasi Menu</span>
                <span className="font-semibold text-[#1a2420]">
                  {formatRupiah(reservation.subtotal)}
                </span>
              </div>
              <div className="flex justify-between items-baseline pt-1 border-t border-[#dce6e0]">
                <span className="font-bold text-[#0f4c3a] text-sm">
                  DP Ditransfer
                </span>
                <span className="font-bold text-[#0f4c3a] text-xl">
                  {formatRupiah(reservation.dpAmount)}
                </span>
              </div>
              <p className="text-[11px] text-[#5c6b64]">
                Tujuan: {reservation.bankTarget || "-"}
                {reservation.senderName ? ` • Pengirim: ${reservation.senderName}` : ""}
              </p>
            </div>

            {reservation.customerNote ? (
              <div className="text-xs text-[#5c6b64] bg-[#faf8f4] border border-[#e6dfd3] rounded-xl p-3">
                <span className="font-semibold text-[#1a2420]">Catatan: </span>
                {reservation.customerNote}
              </div>
            ) : null}

            {/* Thumbnail bukti transfer */}
            {reservation.paymentProofUrl ? (
              <div className="pt-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5c6b64] mb-2">
                  Bukti Transfer Terunggah
                </p>
                <img
                  src={reservation.paymentProofUrl}
                  alt="Bukti Transfer"
                  className="w-full max-h-56 object-contain rounded-xl border border-[#e6dfd3] bg-[#faf8f4]"
                />
              </div>
            ) : null}
          </div>
        </article>

        {/* Action Buttons */}
        <div className="space-y-2.5 no-print">
          <a
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full h-13 rounded-2xl bg-[#16a34a] hover:bg-[#15803d] text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-sm active:scale-[0.99] transition"
          >
            <MessageCircle className="h-5 w-5" />
            Kirim Bukti Pemesanan ke Admin via WA
          </a>

          <button
            type="button"
            onClick={handleDownload}
            className="w-full h-12 rounded-2xl bg-[#0f4c3a] hover:bg-[#0a3629] text-white font-semibold text-sm flex items-center justify-center gap-2 active:scale-[0.99] transition"
          >
            <Download className="h-4 w-4" />
            {downloaded
              ? "Bukti Berhasil Disimpan (PNG)"
              : "Simpan / Download Bukti (PNG)"}
          </button>

          <p className="text-center text-xs text-[#5c6b64] pt-1">
            Simpan kode booking <strong className="text-[#0f4c3a]">{reservation.code}</strong> atau screenshot halaman ini untuk menunjukkan saat kedatangan.
          </p>
        </div>

        <SiteFooter restaurantName={restaurantName} compact />
      </div>
    </main>
  );
}
