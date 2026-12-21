"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Clock, Moon, Search, Sparkles } from "lucide-react";
import type { OperationalStatus } from "@/lib/types";
import SiteFooter from "@/components/SiteFooter";
import CustomerHistorySection from "./CustomerHistorySection";

interface ClosedScreenProps {
  restaurantName: string;
  tagline: string;
  operational: OperationalStatus;
}

export default function ClosedScreen({
  restaurantName,
  tagline,
  operational,
}: ClosedScreenProps) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const pad = (h: number) => `${String(h).padStart(2, "0")}:00`;

  const handleLookup = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = code.trim().toUpperCase();
    if (!cleaned) return;
    router.push(`/bukti/${encodeURIComponent(cleaned)}`);
  };

  return (
    <main className="min-h-dvh bg-ambient-canvas flex flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-md surface-card rounded-[28px] overflow-hidden animate-fade-up">
        <div className="bg-emerald-mesh px-6 py-9 text-center text-white relative overflow-hidden">
          <div className="absolute -right-12 -top-12 h-36 w-36 rounded-full bg-[#f0cf95]/15 blur-2xl pointer-events-none" />
          <div className="relative">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-white/12 border border-white/15 backdrop-blur-sm shadow-inner">
              <Moon className="h-8 w-8 text-[#f3cf92]" />
            </div>
            <p className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-[0.24em] text-[#d9e6e0] font-semibold">
              <Sparkles className="h-3 w-3 text-[#f3cf92]" />
              Sistem Reservasi
            </p>
            <h1 className="font-serif text-3xl sm:text-[34px] font-semibold mt-1 tracking-tight">
              {restaurantName}
            </h1>
            <p className="text-xs text-[#d6e5de] mt-1.5 max-w-xs mx-auto leading-relaxed">
              {tagline}
            </p>
          </div>
        </div>

        <div className="p-6 text-center space-y-5">
          <div className="inline-flex items-center gap-2 rounded-full bg-amber-50/90 border border-amber-200/80 px-4 py-1.5 text-xs font-semibold text-amber-800 shadow-xs">
            <Clock className="h-3.5 w-3.5 text-amber-600" />
            Saat ini pukul {operational.currentTimeWib} WIB — Tutup
          </div>

          <div className="space-y-1.5">
            <h2 className="text-lg font-bold text-[#17211d]">
              Reservasi Ditutup Sementara
            </h2>
            <p className="text-sm text-[#586760] leading-relaxed">
              {operational.message}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 text-left">
            <div className="rounded-2xl bg-gradient-to-br from-[#eef5f1] to-[#e4eee8] p-4 border border-[#d6e5dd]">
              <p className="text-[11px] text-[#4b6358] font-semibold">
                Buka Kembali
              </p>
              <p className="text-xl font-bold text-[#0e4a38] mt-1 tracking-tight">
                {pad(operational.openHourWib)} WIB
              </p>
            </div>
            <div className="rounded-2xl bg-gradient-to-br from-[#fcf6ea] to-[#f6ead3] p-4 border border-[#ebd9b8]">
              <p className="text-[11px] text-[#7b613b] font-semibold">
                Tutup &amp; Backup
              </p>
              <p className="text-xl font-bold text-[#8b5d1c] mt-1 tracking-tight">
                {pad(operational.closeHourWib)} WIB
              </p>
            </div>
          </div>

          <CustomerHistorySection compact />

          <div className="pt-4 border-t border-[#e8e1d5] text-left">
            <p className="text-xs font-semibold text-[#4e5d56] mb-2.5">
              Sudah punya reservasi? Cek bukti pemesanan:
            </p>
            <form onSubmit={handleLookup} className="flex gap-2">
              <div className="relative flex-1">
                <Search className="h-4 w-4 text-[#87948e] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="Contoh: EMR-20261220-ABCD"
                  className="input-modern w-full h-11 pl-10 pr-3 rounded-xl text-sm uppercase"
                />
              </div>
              <button
                type="submit"
                className="btn-emerald h-11 px-5 rounded-xl text-sm font-semibold shrink-0"
              >
                Cek
              </button>
            </form>
          </div>
        </div>
      </div>
      <SiteFooter restaurantName={restaurantName} compact />
    </main>
  );
}
