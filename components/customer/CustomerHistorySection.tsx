"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  History,
  MapPin,
  RefreshCw,
  Trash2,
  Users,
  Utensils,
  XCircle,
} from "lucide-react";
import { formatRupiah, getStatusLabel } from "@/lib/format";
import {
  readCustomerHistory,
  removeReservationFromHistory,
  syncCustomerHistory,
  type CustomerHistoryItem,
} from "@/lib/customer-history";
import { formatTanggalId } from "@/lib/time";

interface CustomerHistorySectionProps {
  id?: string;
  compact?: boolean;
  onCountChange?: (count: number) => void;
}

export default function CustomerHistorySection({
  id = "riwayat-reservasi",
  compact = false,
  onCountChange,
}: CustomerHistorySectionProps) {
  const [items, setItems] = useState<CustomerHistoryItem[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const loadAndSync = useCallback(
    async (showSpinner = false) => {
      const local = readCustomerHistory();
      setItems(local);
      onCountChange?.(local.length);
      setLoaded(true);

      if (local.length === 0) return;

      if (showSpinner) setSyncing(true);
      try {
        const result = await syncCustomerHistory();
        setItems(result.items);
        onCountChange?.(result.items.length);
      } finally {
        if (showSpinner) setSyncing(false);
      }
    },
    [onCountChange]
  );

  useEffect(() => {
    void loadAndSync(false);
  }, [loadAndSync]);

  const handleRemove = (code: string) => {
    const next = removeReservationFromHistory(code);
    setItems(next);
    onCountChange?.(next.length);
  };

  if (!loaded || items.length === 0) {
    return null;
  }

  return (
    <section
      id={id}
      className={`scroll-mt-24 ${compact ? "pt-4 border-t border-[#e8e1d5] text-left" : "space-y-3"}`}
    >
      <div className="flex items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-2 min-w-0">
          {!compact ? (
            <span className="h-7 w-7 rounded-xl bg-[#eaf3ee] border border-[#d0e1d7] flex items-center justify-center shrink-0">
              <History className="h-3.5 w-3.5 text-[#0e4a38]" />
            </span>
          ) : (
            <History className="h-3.5 w-3.5 text-[#0e4a38] shrink-0" />
          )}
          <div className="min-w-0">
            <h2
              className={
                compact
                  ? "text-xs font-bold text-[#17211d]"
                  : "font-serif text-lg font-bold text-[#17211d] leading-tight"
              }
            >
              Riwayat Reservasi Saya{" "}
              <span className="text-xs font-sans font-semibold text-[#0e4a38]">
                ({items.length})
              </span>
            </h2>
            {!compact ? (
              <p className="text-[11px] text-[#586760]">
                Tersimpan otomatis di perangkat ini · status disinkronkan real-time
              </p>
            ) : null}
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadAndSync(true)}
          disabled={syncing}
          className="h-8 px-2.5 rounded-full bg-white border border-[#e3dcd0] text-[11px] font-semibold text-[#475650] hover:text-[#0e4a38] hover:border-[#0e4a38]/40 inline-flex items-center gap-1 shrink-0 transition active:scale-95 disabled:opacity-60"
          title="Perbarui status reservasi"
        >
          <RefreshCw
            className={`h-3 w-3 ${syncing ? "animate-spin" : ""}`}
          />
          <span className={compact ? "hidden" : "inline"}>Cek Status</span>
        </button>
      </div>

      <div className={`space-y-2.5 ${compact ? "mt-2.5" : ""}`}>
        {items.map((item) => {
          const statusMeta =
            item.status === "confirmed"
              ? {
                  icon: CheckCircle2,
                  badge:
                    "bg-emerald-50 text-emerald-800 border-emerald-200/80",
                  accent: "border-l-emerald-500",
                }
              : item.status === "cancelled"
                ? {
                    icon: XCircle,
                    badge: "bg-rose-50 text-rose-800 border-rose-200/80",
                    accent: "border-l-rose-500",
                  }
                : {
                    icon: Clock,
                    badge: "bg-amber-50 text-amber-800 border-amber-200/80",
                    accent: "border-l-amber-400",
                  };
          const StatusIcon = statusMeta.icon;

          return (
            <article
              key={item.code}
              className={`surface-card surface-card-hover rounded-2xl border-l-4 ${statusMeta.accent} ${
                compact ? "p-3" : "p-4"
              } space-y-2.5`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-xs font-bold text-[#0e4a38] tracking-wide">
                      {item.code}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${statusMeta.badge}`}
                    >
                      <StatusIcon className="h-3 w-3" />
                      {getStatusLabel(item.status)}
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-[#17211d] mt-1 truncate">
                    {item.customerName}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleRemove(item.code)}
                  className="h-7 w-7 rounded-lg text-[#8c9791] hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center shrink-0 transition"
                  aria-label={`Hapus ${item.code} dari riwayat perangkat`}
                  title="Hapus dari riwayat perangkat (tidak membatalkan reservasi)"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#586760]">
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3 w-3 text-[#0e4a38]" />
                  {formatTanggalId(item.reservationDate)}
                </span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3 w-3 text-[#0e4a38]" />
                  {item.locationName}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Users className="h-3 w-3 text-[#0e4a38]" />
                  {item.seatCount} kursi
                </span>
                {item.itemCount > 0 ? (
                  <span className="inline-flex items-center gap-1">
                    <Utensils className="h-3 w-3 text-[#8a5d1c]" />
                    {item.itemCount} menu
                  </span>
                ) : null}
              </div>

              {item.status === "cancelled" && item.adminNote ? (
                <p className="text-[11px] text-rose-700 bg-rose-50/80 border border-rose-200/70 rounded-xl px-2.5 py-1.5">
                  Catatan admin: {item.adminNote}
                </p>
              ) : null}

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#efeae0]">
                <div className="text-[11px] text-[#586760]">
                  DP:{" "}
                  <strong className="text-[#0e4a38]">
                    {formatRupiah(item.dpAmount)}
                  </strong>
                </div>
                <Link
                  href={`/bukti/${encodeURIComponent(item.code)}`}
                  className="inline-flex items-center gap-1 rounded-full bg-[#eaf3ee] hover:bg-[#d8e9e0] text-[#0e4a38] px-3 py-1.5 text-[11px] font-bold transition"
                >
                  Lihat Bukti
                  <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
