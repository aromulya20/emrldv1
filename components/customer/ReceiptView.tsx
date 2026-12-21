"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  Coffee,
  Download,
  MapPin,
  MessageCircle,
  Sparkles,
  Users,
  Utensils,
  XCircle,
} from "lucide-react";
import {
  buildCustomerToAdminWaUrl,
  formatRupiah,
  getStatusLabel,
} from "@/lib/format";
import { saveReservationToHistory } from "@/lib/customer-history";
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
    saveReservationToHistory(reservation);
  }, [reservation]);

  const makanan = reservation.items.filter((i) => i.category === "makanan");
  const minuman = reservation.items.filter((i) => i.category === "minuman");

  const statusMeta =
    reservation.status === "confirmed"
      ? {
          icon: CheckCircle2,
          bg: "bg-emerald-50/90 border-emerald-200/90 text-emerald-900",
          pill: "bg-emerald-500 text-white shadow-sm",
          desc: "Pembayaran telah diverifikasi admin. Kami menantikan kehadiran Anda!",
        }
      : reservation.status === "cancelled"
        ? {
            icon: XCircle,
            bg: "bg-rose-50/90 border-rose-200/90 text-rose-900",
            pill: "bg-rose-500 text-white shadow-sm",
            desc: reservation.adminNote
              ? `Reservasi dibatalkan: ${reservation.adminNote}`
              : "Reservasi ini dibatalkan oleh admin.",
          }
        : {
            icon: Clock,
            bg: "bg-amber-50/90 border-amber-200/90 text-amber-900",
            pill: "bg-amber-500 text-white shadow-sm",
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
    <main className="min-h-dvh bg-ambient-canvas py-6 px-4 pb-16">
      <div className="max-w-lg mx-auto space-y-4 animate-fade-up">
        <div className="flex items-center justify-between no-print">
          {onResetToHome ? (
            <button
              type="button"
              onClick={onResetToHome}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/80 border border-[#e3dcd0] px-3.5 py-2 text-xs font-semibold text-[#475650] hover:text-[#0e4a38] hover:border-[#0e4a38]/30 transition"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Beranda
            </button>
          ) : (
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-full bg-white/80 border border-[#e3dcd0] px-3.5 py-2 text-xs font-semibold text-[#475650] hover:text-[#0e4a38] hover:border-[#0e4a38]/30 transition"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Beranda
            </Link>
          )}
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#faf3e6] border border-[#ead9ba] px-3 py-1.5 text-[11px] font-semibold text-[#8a5d1c]">
            <Camera className="h-3.5 w-3.5" />
            Siap di-screenshot
          </span>
        </div>

        {/* Ticket-inspired digital receipt */}
        <article className="surface-card rounded-[28px] overflow-hidden relative">
          <div className="bg-emerald-mesh px-6 py-7 text-center text-white relative overflow-hidden border-b-[3px] border-[#d3a459]">
            <div className="absolute -left-10 -bottom-10 h-32 w-32 rounded-full bg-[#f0cf95]/15 blur-2xl pointer-events-none" />
            <div className="relative">
              <p className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-[0.24em] text-[#d9e6e0] font-semibold">
                <Sparkles className="h-3 w-3 text-[#f3cf92]" />
                Bukti Pembayaran &amp; Pemesanan
              </p>
              <h1 className="font-serif text-3xl font-semibold mt-1 tracking-tight">
                {restaurantName}
              </h1>
              <p className="text-xs text-[#d6e5de] mt-1">{address}</p>

              <div
                className={`mt-4 inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold ${statusMeta.pill}`}
              >
                <StatusIcon className="h-3.5 w-3.5" />
                {getStatusLabel(reservation.status)}
              </div>
            </div>
          </div>

          {/* Perforated ticket notches */}
          <div className="relative px-5 sm:px-6 pt-5 pb-6 space-y-5">
            <div
              className={`rounded-2xl border p-3.5 text-xs leading-relaxed ${statusMeta.bg}`}
            >
              {statusMeta.desc}
            </div>

            <div className="flex items-center justify-between gap-2 pb-4 border-b border-dashed border-[#d9d0c0]">
              <div>
                <p className="text-[10px] uppercase tracking-[0.16em] text-[#586760] font-bold">
                  Kode Booking
                </p>
                <p className="text-xl sm:text-2xl font-mono font-bold text-[#0e4a38] tracking-wide mt-0.5">
                  {reservation.code}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[10px] uppercase tracking-[0.16em] text-[#586760] font-bold">
                  Waktu Pesan
                </p>
                <p className="text-xs font-medium text-[#17211d] mt-1">
                  {formatDateTimeWib(reservation.createdAt)}
                </p>
              </div>
            </div>

            {/* Detail Customer & Lokasi */}
            <div className="grid grid-cols-1 gap-3 text-sm bg-[#faf8f4] rounded-2xl p-4 border border-[#ede6da]">
              <div className="flex justify-between gap-3">
                <span className="text-[#586760]">Nama Pelanggan</span>
                <span className="font-bold text-[#17211d] text-right">
                  {reservation.customerName}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[#586760]">Nomor HP / WA</span>
                <span className="font-semibold text-[#17211d] text-right">
                  {reservation.customerPhone}
                </span>
              </div>
              <div className="h-px bg-[#ebe3d6]" />
              <div className="flex justify-between gap-3">
                <span className="inline-flex items-center gap-1.5 text-[#586760]">
                  <Calendar className="h-4 w-4 text-[#0e4a38]" /> Tanggal
                </span>
                <span className="font-semibold text-[#17211d] text-right">
                  {formatTanggalId(reservation.reservationDate)}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="inline-flex items-center gap-1.5 text-[#586760]">
                  <MapPin className="h-4 w-4 text-[#0e4a38]" /> Lokasi
                </span>
                <span className="font-semibold text-[#17211d] text-right">
                  {reservation.locationName}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="inline-flex items-center gap-1.5 text-[#586760]">
                  <Users className="h-4 w-4 text-[#0e4a38]" /> Jumlah Kursi
                </span>
                <span className="font-semibold text-[#17211d] text-right">
                  {reservation.seatCount} orang
                </span>
              </div>
            </div>

            {/* Menu Dipisah Makanan & Minuman */}
            <div className="pt-4 border-t border-dashed border-[#d9d0c0] space-y-3">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#0e4a38]">
                Daftar Pesanan Menu
              </p>

              {reservation.items.length === 0 ? (
                <p className="text-xs text-[#586760]">
                  Tidak ada pre-order menu (pesan di tempat).
                </p>
              ) : (
                <>
                  {makanan.length > 0 ? (
                    <div className="space-y-1.5">
                      <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase text-[#8a5d1c]">
                        <Utensils className="h-3.5 w-3.5" /> Makanan
                      </p>
                      {makanan.map((item) => (
                        <div
                          key={item.menuItemId}
                          className="flex justify-between text-sm gap-2 py-0.5"
                        >
                          <div>
                            <span className="text-[#17211d] font-medium">
                              {item.name}
                            </span>{" "}
                            <span className="text-[#586760] text-xs font-semibold">
                              ×{item.quantity}
                            </span>
                            {item.notes ? (
                              <p className="text-[11px] text-[#73827b] italic">
                                Catatan: {item.notes}
                              </p>
                            ) : null}
                          </div>
                          <span className="font-semibold text-[#17211d] shrink-0">
                            {formatRupiah(item.price * item.quantity)}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : null}

                  {minuman.length > 0 ? (
                    <div className="space-y-1.5 pt-2">
                      <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase text-[#0e4a38]">
                        <Coffee className="h-3.5 w-3.5" /> Minuman
                      </p>
                      {minuman.map((item) => (
                        <div
                          key={item.menuItemId}
                          className="flex justify-between text-sm gap-2 py-0.5"
                        >
                          <div>
                            <span className="text-[#17211d] font-medium">
                              {item.name}
                            </span>{" "}
                            <span className="text-[#586760] text-xs font-semibold">
                              ×{item.quantity}
                            </span>
                            {item.notes ? (
                              <p className="text-[11px] text-[#73827b] italic">
                                Catatan: {item.notes}
                              </p>
                            ) : null}
                          </div>
                          <span className="font-semibold text-[#17211d] shrink-0">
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
            <div className="rounded-2xl bg-gradient-to-br from-[#eef5f1] to-[#e4eee8] border border-[#d0e1d7] p-4 space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-[#4b6358]">Total Estimasi Menu</span>
                <span className="font-semibold text-[#17211d]">
                  {formatRupiah(reservation.subtotal)}
                </span>
              </div>
              <div className="flex justify-between items-baseline pt-2 border-t border-[#cde0d5]">
                <span className="font-bold text-[#0e4a38] text-sm">
                  DP Ditransfer
                </span>
                <span className="font-bold text-[#0e4a38] text-2xl tracking-tight">
                  {formatRupiah(reservation.dpAmount)}
                </span>
              </div>
              <p className="text-[11px] text-[#4e6359]">
                Tujuan: {reservation.bankTarget || "-"}
                {reservation.senderName
                  ? ` • Pengirim: ${reservation.senderName}`
                  : ""}
              </p>
            </div>

            {reservation.customerNote ? (
              <div className="text-xs text-[#586760] bg-[#faf8f4] border border-[#e6dfd3] rounded-xl p-3.5">
                <span className="font-semibold text-[#17211d]">Catatan: </span>
                {reservation.customerNote}
              </div>
            ) : null}

            {/* Thumbnail bukti transfer */}
            {reservation.paymentProofUrl ? (
              <div className="pt-1">
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#586760] mb-2">
                  Bukti Transfer Terunggah
                </p>
                <div className="rounded-2xl border border-[#e4ddd0] bg-[#faf8f4] p-2">
                  <img
                    src={reservation.paymentProofUrl}
                    alt="Bukti Transfer"
                    className="w-full max-h-56 object-contain rounded-xl"
                  />
                </div>
              </div>
            ) : null}
          </div>
        </article>

        {/* Action Buttons */}
        <div className="space-y-2.5 no-print pt-1">
          <a
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full h-13 rounded-2xl bg-gradient-to-r from-[#16a34a] to-[#128a3e] hover:brightness-105 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-900/15 active:scale-[0.985] transition"
          >
            <MessageCircle className="h-5 w-5" />
            Kirim Bukti Pemesanan ke Admin via WA
          </a>

          <button
            type="button"
            onClick={handleDownload}
            className="btn-emerald w-full h-12 rounded-2xl font-semibold text-sm flex items-center justify-center gap-2"
          >
            <Download className="h-4 w-4" />
            {downloaded
              ? "Bukti Berhasil Disimpan (PNG)"
              : "Simpan / Download Bukti (PNG)"}
          </button>

          <p className="text-center text-xs text-[#586760] pt-1">
            Simpan kode booking{" "}
            <strong className="text-[#0e4a38] font-mono">
              {reservation.code}
            </strong>{" "}
            atau screenshot halaman ini saat kedatangan.
          </p>
        </div>

        <SiteFooter restaurantName={restaurantName} compact />
      </div>
    </main>
  );
}
