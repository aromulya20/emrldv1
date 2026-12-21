"use client";

import { useState } from "react";
import { BookOpen, ExternalLink, FileText, Tag, X, ZoomIn } from "lucide-react";
import { isPdfAsset } from "@/lib/security";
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
  const [tab, setTab] = useState<"all" | "menu_book" | "discount_poster">(
    initialTab
  );
  const [zoomUrl, setZoomUrl] = useState<string | null>(null);

  const filtered =
    tab === "all" ? assets : assets.filter((a) => a.kind === tab);

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#061c15]/60 backdrop-blur-sm p-0 sm:p-4">
      <div className="w-full max-w-3xl max-h-[92dvh] bg-[#f6f4ee] rounded-t-[28px] sm:rounded-[28px] flex flex-col overflow-hidden shadow-2xl border border-white/40 animate-scale-in">
        <div className="flex items-center justify-between px-5 py-4 bg-white/95 border-b border-[#e6dfd3]">
          <div>
            <h3 className="font-serif text-lg font-bold text-[#17211d]">
              Buku Menu &amp; Poster Diskon
            </h3>
            <p className="text-xs text-[#586760]">
              Mendukung pratinjau langsung Gambar &amp; dokumen PDF
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-9 w-9 rounded-full bg-[#f1ede5] hover:bg-[#e5dfd3] flex items-center justify-center text-[#17211d] transition active:scale-95"
            aria-label="Tutup"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex gap-2 px-5 pt-3 pb-3 bg-white/90 border-b border-[#e6dfd3] overflow-x-auto no-scrollbar">
          {[
            { id: "all", label: `Semua (${assets.length})` },
            { id: "menu_book", label: "Buku Menu", icon: BookOpen },
            { id: "discount_poster", label: "Poster Diskon", icon: Tag },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as typeof tab)}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold shrink-0 transition active:scale-95 ${
                  active
                    ? "bg-[#0e4a38] text-white shadow-sm"
                    : "bg-[#f1ede5] text-[#586760] hover:bg-[#e7e1d5]"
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
            <div className="surface-card rounded-2xl py-12 text-center">
              <BookOpen className="h-8 w-8 text-[#b4ab9c] mx-auto mb-2" />
              <p className="text-sm text-[#586760]">
                Belum ada buku menu atau poster pada kategori ini.
              </p>
            </div>
          ) : (
            filtered.map((asset) => {
              const pdf = isPdfAsset(asset);
              return (
                <div
                  key={asset.id}
                  className="surface-card rounded-3xl overflow-hidden"
                >
                  {pdf ? (
                    <div className="bg-[#f1ede5]">
                      <div className="flex items-center justify-between gap-2 px-4 py-3 bg-emerald-mesh text-white text-xs">
                        <span className="inline-flex items-center gap-2 font-semibold truncate">
                          <FileText className="h-4 w-4 text-[#f3cf92] shrink-0" />
                          <span className="truncate">
                            PDF — {asset.title}
                          </span>
                        </span>
                        <a
                          href={asset.imageUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          download={`${asset.title.replace(/[^a-zA-Z0-9_-]+/g, "-")}.pdf`}
                          className="inline-flex items-center gap-1.5 rounded-full bg-white/15 hover:bg-white/25 border border-white/15 px-3 py-1.5 text-[11px] font-semibold shrink-0 transition"
                        >
                          <ExternalLink className="h-3 w-3" />
                          Buka / Unduh
                        </a>
                      </div>
                      <iframe
                        src={asset.imageUrl}
                        title={asset.title}
                        className="w-full h-[58dvh] sm:h-[460px] bg-white border-0"
                      />
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setZoomUrl(asset.imageUrl)}
                      className="block w-full text-left relative group overflow-hidden bg-[#f2eee6]"
                    >
                      <img
                        src={asset.imageUrl}
                        alt={asset.title}
                        className="w-full max-h-96 object-contain transition-transform duration-300 group-hover:scale-[1.02]"
                      />
                      <span className="absolute bottom-3 right-3 inline-flex items-center gap-1 rounded-full bg-black/55 backdrop-blur-sm text-white text-[10px] font-semibold px-2.5 py-1 opacity-90 group-hover:opacity-100">
                        <ZoomIn className="h-3 w-3" /> Perbesar
                      </span>
                    </button>
                  )}

                  <div className="p-4 sm:p-5">
                    <div className="flex items-center gap-2 mb-1.5">
                      <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide bg-[#faf1e1] text-[#8a5d1c] border border-[#eddab6]">
                        {asset.kind === "discount_poster"
                          ? "Poster Diskon"
                          : "Buku Menu"}
                      </span>
                      {pdf ? (
                        <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                          PDF
                        </span>
                      ) : null}
                    </div>
                    <h4 className="font-bold text-[#17211d] text-sm">
                      {asset.title}
                    </h4>
                    {asset.description ? (
                      <p className="text-xs text-[#586760] mt-1 leading-relaxed">
                        {asset.description}
                      </p>
                    ) : null}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {zoomUrl ? (
        <div
          className="fixed inset-0 z-60 bg-black/90 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setZoomUrl(null)}
        >
          <button
            type="button"
            onClick={() => setZoomUrl(null)}
            className="absolute top-4 right-4 h-10 w-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition"
            aria-label="Tutup Zoom"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={zoomUrl}
            alt="Preview"
            className="max-w-full max-h-[88dvh] rounded-2xl object-contain animate-scale-in"
          />
        </div>
      ) : null}
    </div>
  );
}
