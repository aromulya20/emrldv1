"use client";

import { useMemo, useState } from "react";
import {
  Check,
  Coffee,
  Copy,
  MessageCircle,
  Printer,
  Search,
  Utensils,
} from "lucide-react";
import { getStatusLabel, normalizePhoneToWa } from "@/lib/format";
import { formatTanggalId } from "@/lib/time";
import type { Reservation } from "@/lib/types";

interface KitchenSummaryTabProps {
  reservations: Reservation[];
  tomorrowWib: string;
  todayWib: string;
}

export default function KitchenSummaryTab({
  reservations,
  tomorrowWib,
  todayWib,
}: KitchenSummaryTabProps) {
  const [selectedDate, setSelectedDate] = useState(tomorrowWib);
  const [customerFilter, setCustomerFilter] = useState("");
  const [includePending, setIncludePending] = useState(true);
  const [copied, setCopied] = useState(false);

  // Active reservations for the chosen date (excluding cancelled)
  const dayReservations = useMemo(() => {
    return reservations.filter((r) => {
      if (r.reservationDate !== selectedDate) return false;
      if (r.status === "cancelled") return false;
      if (!includePending && r.status !== "confirmed") return false;
      return true;
    });
  }, [reservations, selectedDate, includePending]);

  // Unique customer names dropdown list for quick filtering
  const customerNames = useMemo(() => {
    return Array.from(new Set(dayReservations.map((r) => r.customerName))).sort();
  }, [dayReservations]);

  // Filtered by customer name
  const filteredReservations = useMemo(() => {
    const q = customerFilter.trim().toLowerCase();
    if (!q) return dayReservations;
    return dayReservations.filter((r) =>
      r.customerName.toLowerCase().includes(q)
    );
  }, [dayReservations, customerFilter]);

  // Aggregate Makanan & Minuman separately
  const totals = useMemo(() => {
    const makananMap = new Map<string, number>();
    const minumanMap = new Map<string, number>();

    for (const r of filteredReservations) {
      for (const item of r.items) {
        if (item.category === "makanan") {
          makananMap.set(item.name, (makananMap.get(item.name) ?? 0) + item.quantity);
        } else {
          minumanMap.set(item.name, (minumanMap.get(item.name) ?? 0) + item.quantity);
        }
      }
    }

    return {
      makanan: Array.from(makananMap.entries()).sort((a, b) => b[1] - a[1]),
      minuman: Array.from(minumanMap.entries()).sort((a, b) => b[1] - a[1]),
    };
  }, [filteredReservations]);

  const handleCopyText = async () => {
    const lines: string[] = [
      `*RINGKASAN PERSIAPAN MENU DAPUR*`,
      `Tanggal: ${formatTanggalId(selectedDate)}`,
      ...(customerFilter ? [`Filter Pelanggan: ${customerFilter}`] : []),
      ``,
      `*=== REKAP TOTAL MAKANAN ===*`,
      ...(totals.makanan.length
        ? totals.makanan.map(([name, qty]) => `- ${name}: ${qty} porsi`)
        : ["- (tidak ada)"]),
      ``,
      `*=== REKAP TOTAL MINUMAN ===*`,
      ...(totals.minuman.length
        ? totals.minuman.map(([name, qty]) => `- ${name}: ${qty} gelas`)
        : ["- (tidak ada)"]),
      ``,
      `*=== DETAIL PER PELANGGAN ===*`,
    ];

    for (const r of filteredReservations) {
      const food = r.items
        .filter((i) => i.category === "makanan")
        .map((i) => `  • ${i.name} x${i.quantity}${i.notes ? ` (${i.notes})` : ""}`);
      const drink = r.items
        .filter((i) => i.category === "minuman")
        .map((i) => `  • ${i.name} x${i.quantity}${i.notes ? ` (${i.notes})` : ""}`);
      lines.push(
        ``,
        `👤 *${r.customerName}* (${r.customerPhone}) — ${r.locationName} / ${r.seatCount} kursi [${getStatusLabel(r.status)}]`,
        `  Makanan:`,
        ...(food.length ? food : ["  - (tidak ada)"]),
        `  Minuman:`,
        ...(drink.length ? drink : ["  - (tidak ada)"])
      );
    }

    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // noop
    }
  };

  return (
    <div className="space-y-4">
      <div className="surface-card rounded-3xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
        <div>
          <h2 className="font-serif text-2xl sm:text-[26px] font-bold text-[#17211d] tracking-tight">
            Ringkasan Menu Dapur (Besok)
          </h2>
          <p className="text-xs sm:text-sm text-[#586760] mt-1">
            Daftar persiapan terpisah antara makanan dan minuman, dapat difilter berdasarkan nama pelanggan.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCopyText()}
            className="btn-emerald h-10 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5" /> Tersalin
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" /> Salin ke WA Dapur
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="h-9 px-3 rounded-xl bg-white border border-[#dcd4c6] text-[#1a2420] text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Printer className="h-3.5 w-3.5" />
            Cetak
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white border border-[#e6dfd3] rounded-2xl p-4 space-y-3 no-print">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div>
            <label className="text-[11px] font-semibold text-[#5c6b64] block mb-1">
              Tanggal Persiapan
            </label>
            <div className="flex gap-1.5">
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="flex-1 h-10 px-3 rounded-xl border border-[#dcd4c6] bg-[#faf8f4] text-xs focus:outline-none focus:border-[#0f4c3a]"
              />
              <button
                type="button"
                onClick={() => setSelectedDate(tomorrowWib)}
                className={`px-2.5 rounded-xl text-[11px] font-semibold ${
                  selectedDate === tomorrowWib
                    ? "bg-[#0f4c3a] text-white"
                    : "bg-[#f4f1eb] text-[#5c6b64]"
                }`}
              >
                Besok
              </button>
              <button
                type="button"
                onClick={() => setSelectedDate(todayWib)}
                className={`px-2.5 rounded-xl text-[11px] font-semibold ${
                  selectedDate === todayWib
                    ? "bg-[#0f4c3a] text-white"
                    : "bg-[#f4f1eb] text-[#5c6b64]"
                }`}
              >
                Hari Ini
              </button>
            </div>
          </div>

          <div className="sm:col-span-2">
            <label className="text-[11px] font-semibold text-[#5c6b64] block mb-1">
              Filter Nama Pelanggan
            </label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="h-4 w-4 text-[#8d9993] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={customerFilter}
                  onChange={(e) => setCustomerFilter(e.target.value)}
                  placeholder="Ketik nama pelanggan..."
                  className="w-full h-10 pl-9 pr-3 rounded-xl border border-[#dcd4c6] bg-[#faf8f4] text-xs focus:outline-none focus:border-[#0f4c3a]"
                />
              </div>
              {customerNames.length > 0 ? (
                <select
                  value=""
                  onChange={(e) => setCustomerFilter(e.target.value)}
                  className="h-10 px-2.5 rounded-xl border border-[#dcd4c6] bg-[#faf8f4] text-xs max-w-44"
                >
                  <option value="">Pilih cepat...</option>
                  {customerNames.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              ) : null}
              {customerFilter ? (
                <button
                  type="button"
                  onClick={() => setCustomerFilter("")}
                  className="h-10 px-3 rounded-xl bg-[#f4f1eb] text-xs font-medium text-[#5c6b64]"
                >
                  Reset
                </button>
              ) : null}
            </div>
          </div>
        </div>

        <label className="inline-flex items-center gap-2 text-xs text-[#5c6b64] cursor-pointer">
          <input
            type="checkbox"
            checked={includePending}
            onChange={(e) => setIncludePending(e.target.checked)}
            className="rounded border-[#dcd4c6] text-[#0f4c3a]"
          />
          Sertakan pesanan berstatus &ldquo;Menunggu Validasi&rdquo;
        </label>
      </div>

      {/* Print Header */}
      <div className="hidden print:block pb-2 border-b border-black">
        <h1 className="text-xl font-bold">
          Ringkasan Persiapan Menu — {formatTanggalId(selectedDate)}
        </h1>
        {customerFilter ? <p className="text-sm">Filter: {customerFilter}</p> : null}
      </div>

      {/* Aggregate Totals — Separated Makanan & Minuman */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <section className="bg-white border border-[#efe2cc] rounded-2xl overflow-hidden shadow-xs">
          <div className="bg-[#fbf6ee] px-4 py-3 border-b border-[#efe2cc] flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#8a5e1e] inline-flex items-center gap-1.5">
              <Utensils className="h-4 w-4" />
              Total Persiapan Makanan
            </h3>
            <span className="text-xs font-bold text-[#8a5e1e]">
              {totals.makanan.reduce((s, [, q]) => s + q, 0)} porsi
            </span>
          </div>
          <div className="p-4">
            {totals.makanan.length === 0 ? (
              <p className="text-xs text-[#7a8680]">
                Belum ada pesanan makanan untuk tanggal ini.
              </p>
            ) : (
              <ul className="divide-y divide-[#f2ebe0]">
                {totals.makanan.map(([name, qty]) => (
                  <li
                    key={name}
                    className="py-2 flex items-center justify-between text-sm gap-2"
                  >
                    <span className="font-medium text-[#1a2420]">{name}</span>
                    <span className="rounded-full bg-[#fbf6ee] border border-[#e7d6b8] px-2.5 py-0.5 text-xs font-bold text-[#8a5e1e] shrink-0">
                      {qty} porsi
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <section className="bg-white border border-[#dce6e0] rounded-2xl overflow-hidden shadow-xs">
          <div className="bg-[#f4f7f5] px-4 py-3 border-b border-[#dce6e0] flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#0f4c3a] inline-flex items-center gap-1.5">
              <Coffee className="h-4 w-4" />
              Total Persiapan Minuman
            </h3>
            <span className="text-xs font-bold text-[#0f4c3a]">
              {totals.minuman.reduce((s, [, q]) => s + q, 0)} gelas
            </span>
          </div>
          <div className="p-4">
            {totals.minuman.length === 0 ? (
              <p className="text-xs text-[#7a8680]">
                Belum ada pesanan minuman untuk tanggal ini.
              </p>
            ) : (
              <ul className="divide-y divide-[#e8efeb]">
                {totals.minuman.map(([name, qty]) => (
                  <li
                    key={name}
                    className="py-2 flex items-center justify-between text-sm gap-2"
                  >
                    <span className="font-medium text-[#1a2420]">{name}</span>
                    <span className="rounded-full bg-[#e8f1ed] px-2.5 py-0.5 text-xs font-bold text-[#0f4c3a] shrink-0">
                      {qty} gelas
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>

      {/* Per-Customer Detail (Food & Drink separated) */}
      <div className="space-y-3">
        <h3 className="text-sm font-bold text-[#1a2420]">
          Rincian per Pelanggan ({filteredReservations.length} reservasi)
        </h3>

        {filteredReservations.length === 0 ? (
          <div className="bg-white border border-[#e6dfd3] rounded-2xl p-8 text-center text-sm text-[#5c6b64]">
            Tidak ada pesanan untuk {formatTanggalId(selectedDate)}.
          </div>
        ) : (
          filteredReservations.map((res) => {
            const makanan = res.items.filter((i) => i.category === "makanan");
            const minuman = res.items.filter((i) => i.category === "minuman");

            return (
              <div
                key={res.id}
                className="bg-white border border-[#e6dfd3] rounded-2xl p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#efe9de]">
                  <div>
                    <p className="font-bold text-base text-[#1a2420]">
                      {res.customerName}
                    </p>
                    <p className="text-xs text-[#5c6b64]">
                      {res.customerPhone} · {res.locationName} ({res.seatCount} kursi) ·{" "}
                      <span className="font-semibold">{getStatusLabel(res.status)}</span>
                    </p>
                  </div>
                  <a
                    href={`https://wa.me/${normalizePhoneToWa(res.customerPhone)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="no-print h-8 px-3 rounded-lg bg-[#16a34a] text-white text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    Hubungi
                  </a>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="rounded-xl bg-[#fbf6ee]/70 border border-[#efe2cc] p-3 space-y-1.5">
                    <p className="font-bold uppercase tracking-wide text-[#8a5e1e] inline-flex items-center gap-1">
                      <Utensils className="h-3.5 w-3.5" /> Makanan
                    </p>
                    {makanan.length === 0 ? (
                      <p className="text-[#7a8680]">Tidak ada makanan.</p>
                    ) : (
                      <ul className="space-y-1">
                        {makanan.map((m) => (
                          <li key={m.menuItemId} className="text-[#1a2420]">
                            <span className="font-semibold">{m.name}</span> ×{m.quantity}
                            {m.notes ? (
                              <span className="text-[#7a6342] italic"> — {m.notes}</span>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="rounded-xl bg-[#f4f7f5] border border-[#dce6e0] p-3 space-y-1.5">
                    <p className="font-bold uppercase tracking-wide text-[#0f4c3a] inline-flex items-center gap-1">
                      <Coffee className="h-3.5 w-3.5" /> Minuman
                    </p>
                    {minuman.length === 0 ? (
                      <p className="text-[#7a8680]">Tidak ada minuman.</p>
                    ) : (
                      <ul className="space-y-1">
                        {minuman.map((m) => (
                          <li key={m.menuItemId} className="text-[#1a2420]">
                            <span className="font-semibold">{m.name}</span> ×{m.quantity}
                            {m.notes ? (
                              <span className="text-[#5c6b64] italic"> — {m.notes}</span>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
