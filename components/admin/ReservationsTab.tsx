"use client";

import { useMemo, useState } from "react";
import {
  CheckCircle2,
  Coffee,
  ExternalLink,
  Eye,
  MessageCircle,
  Search,
  Utensils,
  X,
  XCircle,
} from "lucide-react";
import {
  buildAdminReminderWaUrl,
  formatRupiah,
  getStatusLabel,
} from "@/lib/format";
import { formatDateTimeWib, formatTanggalId } from "@/lib/time";
import type { Reservation, ReservationStatus } from "@/lib/types";

interface ReservationsTabProps {
  reservations: Reservation[];
  restaurantName: string;
  onRefresh: () => Promise<void>;
}

export default function ReservationsTab({
  reservations,
  restaurantName,
  onRefresh,
}: ReservationsTabProps) {
  const [statusFilter, setStatusFilter] = useState<"all" | ReservationStatus>("all");
  const [search, setSearch] = useState("");
  const [dateFilter, setDateFilter] = useState("");
  const [proofModal, setProofModal] = useState<Reservation | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return reservations.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (dateFilter && r.reservationDate !== dateFilter) return false;
      if (
        q &&
        !r.customerName.toLowerCase().includes(q) &&
        !r.customerPhone.toLowerCase().includes(q) &&
        !r.code.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [reservations, statusFilter, search, dateFilter]);

  const counts = useMemo(() => {
    return {
      all: reservations.length,
      pending: reservations.filter((r) => r.status === "pending").length,
      confirmed: reservations.filter((r) => r.status === "confirmed").length,
      cancelled: reservations.filter((r) => r.status === "cancelled").length,
    };
  }, [reservations]);

  const handleStatusChange = async (
    id: string,
    status: ReservationStatus,
    adminNote?: string
  ) => {
    setUpdatingId(id);
    try {
      const res = await fetch(`/api/admin/reservations/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, adminNote }),
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        alert(err.error || "Gagal memperbarui status.");
        return;
      }
      setProofModal(null);
      setNoteDraft("");
      await onRefresh();
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-serif text-2xl font-bold text-[#1a2420]">
            Validasi Pesanan Masuk
          </h2>
          <p className="text-xs text-[#5c6b64]">
            Cek bukti transfer, konfirmasi/batalkan reservasi, dan kirim reminder via WhatsApp.
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-[#e6dfd3] rounded-2xl p-4 space-y-3">
        <div className="flex gap-2 overflow-x-auto no-scrollbar">
          {[
            { id: "all", label: `Semua (${counts.all})` },
            { id: "pending", label: `Menunggu (${counts.pending})` },
            { id: "confirmed", label: `Terkonfirmasi (${counts.confirmed})` },
            { id: "cancelled", label: `Dibatalkan (${counts.cancelled})` },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id as typeof statusFilter)}
              className={`px-3.5 py-2 rounded-full text-xs font-semibold shrink-0 transition ${
                statusFilter === f.id
                  ? "bg-[#0f4c3a] text-white"
                  : "bg-[#f4f1eb] text-[#5c6b64]"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className="relative sm:col-span-2">
            <Search className="h-4 w-4 text-[#8d9993] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama pelanggan, no. HP, atau kode booking..."
              className="w-full h-10 pl-9 pr-3 rounded-xl border border-[#dcd4c6] bg-[#faf8f4] text-xs focus:outline-none focus:border-[#0f4c3a]"
            />
          </div>
          <div className="flex gap-1.5">
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="flex-1 h-10 px-3 rounded-xl border border-[#dcd4c6] bg-[#faf8f4] text-xs focus:outline-none focus:border-[#0f4c3a]"
            />
            {dateFilter ? (
              <button
                type="button"
                onClick={() => setDateFilter("")}
                className="h-10 px-2.5 rounded-xl bg-[#f4f1eb] text-[#5c6b64] text-xs"
              >
                Reset
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {/* Reservation Cards */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-[#e6dfd3] rounded-2xl p-10 text-center text-sm text-[#5c6b64]">
          Tidak ada pesanan yang sesuai filter.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((res) => {
            const makanan = res.items.filter((i) => i.category === "makanan");
            const minuman = res.items.filter((i) => i.category === "minuman");
            const badgeClass =
              res.status === "confirmed"
                ? "bg-emerald-100 text-emerald-800"
                : res.status === "cancelled"
                  ? "bg-rose-100 text-rose-800"
                  : "bg-amber-100 text-amber-800";

            return (
              <div
                key={res.id}
                className="bg-white border border-[#e6dfd3] rounded-2xl p-4 sm:p-5 space-y-3 shadow-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-xs font-bold text-[#0f4c3a] bg-[#e8f1ed] px-2.5 py-0.5 rounded-full">
                        {res.code}
                      </span>
                      <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${badgeClass}`}>
                        {getStatusLabel(res.status)}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-[#1a2420] mt-1.5">
                      {res.customerName}
                    </h3>
                    <p className="text-xs text-[#5c6b64]">
                      {res.customerPhone} · Dipesan {formatDateTimeWib(res.createdAt)}
                    </p>
                  </div>

                  <div className="text-left sm:text-right">
                    <p className="text-xs text-[#5c6b64]">DP Ditransfer</p>
                    <p className="text-lg font-bold text-[#0f4c3a]">
                      {formatRupiah(res.dpAmount)}
                    </p>
                    <p className="text-[11px] text-[#7a8680]">
                      dari estimasi {formatRupiah(res.subtotal)}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs bg-[#faf8f4] rounded-xl p-3 border border-[#ede7dc]">
                  <div>
                    <span className="text-[#7a8680] block">Tanggal</span>
                    <span className="font-semibold text-[#1a2420]">
                      {formatTanggalId(res.reservationDate)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#7a8680] block">Lokasi & Kursi</span>
                    <span className="font-semibold text-[#1a2420]">
                      {res.locationName} ({res.seatCount} kursi)
                    </span>
                  </div>
                  <div>
                    <span className="text-[#7a8680] block">Bank Tujuan / Pengirim</span>
                    <span className="font-semibold text-[#1a2420]">
                      {res.bankTarget || "-"}
                      {res.senderName ? ` (${res.senderName})` : ""}
                    </span>
                  </div>
                </div>

                {(makanan.length > 0 || minuman.length > 0) ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    {makanan.length > 0 ? (
                      <div className="rounded-xl border border-[#efe2cc] bg-[#fbf6ee]/60 p-2.5">
                        <p className="font-bold text-[#8a5e1e] inline-flex items-center gap-1 mb-1">
                          <Utensils className="h-3 w-3" /> Makanan
                        </p>
                        <ul className="space-y-0.5 text-[#1a2420]">
                          {makanan.map((m) => (
                            <li key={m.menuItemId}>
                              • {m.name} ×{m.quantity}
                              {m.notes ? ` (${m.notes})` : ""}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                    {minuman.length > 0 ? (
                      <div className="rounded-xl border border-[#dce6e0] bg-[#f4f7f5]/80 p-2.5">
                        <p className="font-bold text-[#0f4c3a] inline-flex items-center gap-1 mb-1">
                          <Coffee className="h-3 w-3" /> Minuman
                        </p>
                        <ul className="space-y-0.5 text-[#1a2420]">
                          {minuman.map((m) => (
                            <li key={m.menuItemId}>
                              • {m.name} ×{m.quantity}
                              {m.notes ? ` (${m.notes})` : ""}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {res.customerNote || res.adminNote ? (
                  <div className="text-xs space-y-1">
                    {res.customerNote ? (
                      <p className="text-[#5c6b64]">
                        <strong>Catatan Pelanggan:</strong> {res.customerNote}
                      </p>
                    ) : null}
                    {res.adminNote ? (
                      <p className="text-[#0f4c3a]">
                        <strong>Catatan Admin:</strong> {res.adminNote}
                      </p>
                    ) : null}
                  </div>
                ) : null}

                {/* Action buttons */}
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#efe9de]">
                  <button
                    type="button"
                    onClick={() => {
                      setProofModal(res);
                      setNoteDraft(res.adminNote || "");
                    }}
                    className="h-9 px-3 rounded-xl bg-[#f4f1eb] hover:bg-[#e8e1d5] text-[#1a2420] text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Cek Bukti TF
                  </button>

                  {res.status !== "confirmed" ? (
                    <button
                      type="button"
                      disabled={updatingId === res.id}
                      onClick={() =>
                        void handleStatusChange(res.id, "confirmed", "Pembayaran DP terverifikasi")
                      }
                      className="h-9 px-3.5 rounded-xl bg-[#0f4c3a] hover:bg-[#0a3629] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Konfirmasi
                    </button>
                  ) : null}

                  {res.status !== "cancelled" ? (
                    <button
                      type="button"
                      disabled={updatingId === res.id}
                      onClick={() => {
                        setProofModal(res);
                        setNoteDraft(res.adminNote || "");
                      }}
                      className="h-9 px-3 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold inline-flex items-center gap-1.5 border border-rose-200 disabled:opacity-50"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Batalkan
                    </button>
                  ) : null}

                  <a
                    href={buildAdminReminderWaUrl(res, restaurantName)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-9 px-3.5 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    Reminder WA
                  </a>

                  <a
                    href={`/bukti/${encodeURIComponent(res.code)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-9 px-3 rounded-xl border border-[#dcd4c6] text-[#5c6b64] hover:text-[#1a2420] text-xs font-medium inline-flex items-center gap-1 ml-auto"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Bukti
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Cek Bukti Transfer & Validasi / Batalkan */}
      {proofModal ? (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full max-h-[92dvh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#e6dfd3]">
              <div>
                <h3 className="font-bold text-base text-[#1a2420]">
                  Validasi Transfer — {proofModal.code}
                </h3>
                <p className="text-xs text-[#5c6b64]">
                  {proofModal.customerName} · DP {formatRupiah(proofModal.dpAmount)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setProofModal(null)}
                className="h-8 w-8 rounded-full bg-[#f4f1eb] flex items-center justify-center"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {proofModal.paymentProofUrl ? (
                <img
                  src={proofModal.paymentProofUrl}
                  alt="Bukti Transfer"
                  className="w-full max-h-96 object-contain rounded-2xl border border-[#e6dfd3] bg-[#faf8f4]"
                />
              ) : (
                <p className="text-sm text-center text-[#5c6b64] py-8">
                  Tidak ada gambar bukti transfer.
                </p>
              )}

              <div className="text-xs bg-[#faf8f4] rounded-xl p-3 border border-[#e6dfd3] space-y-1">
                <p>
                  <strong>Bank Tujuan:</strong> {proofModal.bankTarget || "-"}
                </p>
                <p>
                  <strong>Nama Pengirim:</strong> {proofModal.senderName || "-"}
                </p>
                <p>
                  <strong>Nominal DP:</strong> {formatRupiah(proofModal.dpAmount)}
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#1a2420]">
                  Catatan Validasi / Alasan Pembatalan
                </label>
                <textarea
                  rows={2}
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                  placeholder="Contoh: Mutasi BCA masuk Rp 250.000 / Transfer belum masuk..."
                  className="w-full px-3 py-2 rounded-xl border border-[#dcd4c6] bg-[#faf8f4] text-xs focus:outline-none focus:border-[#0f4c3a]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={updatingId === proofModal.id}
                  onClick={() =>
                    void handleStatusChange(proofModal.id, "cancelled", noteDraft || "Pembayaran tidak valid / dibatalkan admin")
                  }
                  className="h-11 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  <XCircle className="h-4 w-4" />
                  Batalkan Pesanan
                </button>
                <button
                  type="button"
                  disabled={updatingId === proofModal.id}
                  onClick={() =>
                    void handleStatusChange(proofModal.id, "confirmed", noteDraft || "Pembayaran DP terverifikasi")
                  }
                  className="h-11 rounded-xl bg-[#0f4c3a] hover:bg-[#0a3629] text-white text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Konfirmasi Lunas DP
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
