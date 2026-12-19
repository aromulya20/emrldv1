"use client";

import { useState } from "react";
import { BookOpen, Tag, X } from "lucide-react";
import type { PromoAsset } from "@/lib/types";

interface PromoGalleryModalProps {
  assets: PromoAsset[];
  initialTab?: "all" | "menu_book" | "discount_poster";
  onClose: () => void;
}

export default function PromoGalleryModal({
  assets,
  initialTab = "all",
  onClose,
}: PromoGalleryModalProps) {
  const [tab, setTab] = useState<"all" | "menu_book" | "discount_poster">(initialTab);
  const [zoomUrl, setZoomUrl] = useState<string | null>(null);

  const filtered =
    tab === "all" ? assets : assets.filter((a) => a.kind === tab);

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full max-w-2xl max-h-[90dvh] bg-[#faf8f4] rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 bg-white border-b border-[#e6dfd3]">
          <div>
            <h3 className="text-base font-bold text-[#1a2420]">
              Buku Menu & Poster Diskon
            </h3>
            <p className="text-xs text-[#5c6b64]">
              Ketuk gambar untuk memperbesar
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-9 w-9 rounded-full bg-[#f4f1eb] flex items-center justify-center text-[#1a2420]"
            aria-label="Tutup"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex gap-2 px-5 pt-3 pb-2 bg-white border-b border-[#e6dfd3] overflow-x-auto no-scrollbar">
          {[
            { id: "all", label: `Semua (${assets.length})` },
            {
              id: "discount_poster",
              label: "Poster Diskon",
              icon: Tag,
            },
            {
              id: "menu_book",
              label: "Buku Menu",
              icon: BookOpen,
            },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as typeof tab)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold shrink-0 transition ${
                  active
                    ? "bg-[#0f4c3a] text-white"
                    : "bg-[#f4f1eb] text-[#5c6b64]"
                }`}
              >
                {Icon ? <Icon className="h-3.5 w-3.5" /> : null}
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
          {filtered.length === 0 ? (
            <p className="text-sm text-center text-[#5c6b64] py-10">
              Belum ada gambar pada kategori ini.
            </p>
          ) : (
            filtered.map((asset) => (
              <div
                key={asset.id}
                className="bg-white border border-[#e6dfd3] rounded-2xl overflow-hidden shadow-xs"
              >
                <button
                  type="button"
                  onClick={() => setZoomUrl(asset.imageUrl)}
                  className="block w-full text-left"
                >
                  <img
                    src={asset.imageUrl}
                    alt={asset.title}
                    className="w-full max-h-80 object-cover bg-[#efe9de]"
                  />
                </button>
                <div className="p-4">
                  <div className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold bg-[#f8f1e4] text-[#8a5e1e] mb-1.5">
                    {asset.kind === "discount_poster" ? "Poster Diskon" : "Buku Menu"}
                  </div>
                  <h4 className="font-semibold text-[#1a2420] text-sm">
                    {asset.title}
                  </h4>
                  {asset.description ? (
                    <p className="text-xs text-[#5c6b64] mt-1">
                      {asset.description}
                    </p>
                  ) : null}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {zoomUrl ? (
        <div
          className="fixed inset-0 z-60 bg-black/90 flex items-center justify-center p-4"
          onClick={() => setZoomUrl(null)}
        >
          <button
            type="button"
            onClick={() => setZoomUrl(null)}
            className="absolute top-4 right-4 h-10 w-10 rounded-full bg-white/15 text-white flex items-center justify-center"
            aria-label="Tutup Zoom"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={zoomUrl}
            alt="Preview"
            className="max-w-full max-h-[88dvh] rounded-xl object-contain"
          />
        </div>
      ) : null}
    </div>
  );
}
