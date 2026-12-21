"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Clock, Moon, Search } from "lucide-react";
import type { OperationalStatus } from "@/lib/types";
import SiteFooter from "@/components/SiteFooter";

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
    <main className="min-h-dvh bg-[#faf8f4] flex flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-md bg-white border border-[#e6dfd3] rounded-3xl shadow-sm overflow-hidden">
        <div className="bg-[#0f4c3a] px-6 py-8 text-center text-white relative">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-white/15 backdrop-blur-sm">
            <Moon className="h-7 w-7 text-[#f3cf92]" />
          </div>
          <p className="text-[11px] uppercase tracking-[0.22em] text-[#d9e6e0] font-semibold">
            Sistem Reservasi
          </p>
          <h1 className="font-serif text-3xl font-semibold mt-1">
            {restaurantName}
          </h1>
          <p className="text-xs text-[#d9e6e0] mt-1">{tagline}</p>
        </div>

        <div className="p-6 text-center space-y-5">
          <div className="inline-flex items-center gap-2 rounded-full bg-amber-50 border border-amber-200 px-3.5 py-1.5 text-xs font-semibold text-amber-800">
            <Clock className="h-3.5 w-3.5" />
            Saat ini pukul {operational.currentTimeWib} WIB — Tutup
          </div>

          <div className="space-y-2">
            <h2 className="text-lg font-semibold text-[#1a2420]">
              Reservasi Ditutup Sementara
            </h2>
            <p className="text-sm text-[#5c6b64] leading-relaxed">
              {operational.message}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 text-left">
            <div className="rounded-2xl bg-[#f4f7f5] p-3.5 border border-[#e2ebe6]">
              <p className="text-[11px] text-[#5c6b64] font-medium">Buka Kembali</p>
              <p className="text-lg font-bold text-[#0f4c3a] mt-0.5">
                {pad(operational.openHourWib)} WIB
              </p>
            </div>
            <div className="rounded-2xl bg-[#fbf6ee] p-3.5 border border-[#efe2cc]">
              <p className="text-[11px] text-[#7a6342] font-medium">Tutup & Backup</p>
              <p className="text-lg font-bold text-[#8a5e1e] mt-0.5">
                {pad(operational.closeHourWib)} WIB
              </p>
            </div>
          </div>

          <div className="pt-4 border-t border-[#e6dfd3] text-left">
            <p className="text-xs font-medium text-[#5c6b64] mb-2">
              Sudah punya reservasi? Cek bukti pemesanan:
            </p>
            <form onSubmit={handleLookup} className="flex gap-2">
              <div className="relative flex-1">
                <Search className="h-4 w-4 text-[#8d9993] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="Contoh: EMR-20261220-ABCD"
                  className="w-full h-11 pl-9 pr-3 rounded-xl border border-[#dcd4c6] bg-[#faf8f4] text-sm uppercase focus:outline-none focus:border-[#0f4c3a]"
                />
              </div>
              <button
                type="submit"
                className="h-11 px-4 rounded-xl bg-[#0f4c3a] text-white text-sm font-semibold active:scale-[0.98]"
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
